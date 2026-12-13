import type { z } from "zod";
import { logger } from "@/lib/logger";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { AppDb } from "@/server/db/client";
import { LlmInvalidAnswerError } from "@/server/errors/llm-unavailable";
import {
  type ChatJsonOptions,
  chatJson,
  type LlmMessage,
} from "@/server/llm/client";
import type { ProxySourceOverrides } from "@/server/services/proxy";
import { getUserProxyOverrides } from "@/server/settings/profile";
import type { ThemeRunDetail } from "@/server/themes/activity";
import {
  type ChannelContext,
  loadChannelContext,
} from "@/server/themes/channel-context";
import {
  buildClassificationMessages,
  buildMissingThemesMessages,
  buildTaxonomyMessages,
  type ChannelForPrompt,
  classificationKey,
  type ThemeForPrompt,
} from "@/server/themes/prompts";
import {
  classificationAnswerSchema,
  normalizeClassification,
  normalizeThemeProposals,
  themeProposalsSchema,
} from "@/server/themes/responses";
import {
  type ChannelThemeRow,
  insertThemes,
  listSubscribedChannels,
  listUserThemes,
  parseThemeExamples,
  readChannelThemes,
  type SubscribedChannel,
  saveAiClassification,
  type ThemeRow,
} from "@/server/themes/store";

/**
 * One pass of the theme classification for a user, in three steps:
 * 1. taxonomy — durable themes from the watched channels, when the user has
 *    none yet (or on a rebuild, around the themes the user kept);
 * 2. classification — every subscription without a theme, by batches of 20,
 *    saved batch by batch so that an interrupted pass resumes where it was;
 * 3. missing themes — after a large classification, the channels left in
 *    "Other" or with a low confidence get new themes and are reclassified.
 * Channels the user placed by hand are never overwritten.
 */

export type ThemePassPhase = "taxonomy" | "classify" | "missing" | "reclassify";

export type ThemePassProgress = {
  phase: ThemePassPhase;
  done: number;
  total: number;
};

export type ThemePassOptions = {
  /** Propose themes again, keeping the ones left after `clearAiThemes`. */
  rebuild?: boolean;
  /** Channels that already failed in this process; left for a later pass. */
  skipChannelIds?: ReadonlySet<string>;
  onProgress?: (progress: ThemePassProgress) => void;
  /** What the pass did, batch by batch, for the Activity page. */
  onDetails?: (details: ThemeRunDetail[]) => void;
};

export type ThemePassResult = {
  classified: number;
  reclassified: number;
  themesAdded: number;
  /** Channels the LLM gave no usable answer for. */
  skippedChannelIds: string[];
};

const BATCH_SIZE = 20;
const CONTEXT_CONCURRENCY = 6;
const PROMPT_EXAMPLES = 8;
const TAXONOMY_MAX_CHANNELS = 400;
/** Below this many watched channels the taxonomy looks at all subscriptions. */
const TAXONOMY_MIN_WATCHED = 8;
const TAXONOMY_MAX_THEMES = 16;
const TAXONOMY_MIN_NEW_THEMES = 4;
/** Below this confidence a classification counts as a doubt. */
export const DOUBT_CONFIDENCE = 0.5;
/** The missing-themes step only follows a classification at least this large. */
const MISSING_MIN_CLASSIFIED = 40;
const MISSING_MIN_DOUBTFUL_WATCHED = 5;
const MISSING_MIN_DOUBTFUL = 15;
const MISSING_MAX_CHANNELS = 150;
const MISSING_MAX_THEMES = 8;

function byViewsDesc(a: SubscribedChannel, b: SubscribedChannel): number {
  return b.views - a.views;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

/** Themes as the LLM sees them; hand-placed channels come first as examples. */
export function toPromptThemes(
  themeRows: readonly ThemeRow[],
  assignments: readonly ChannelThemeRow[],
  channelNames: ReadonlyMap<string, string | null>,
): ThemeForPrompt[] {
  return themeRows.map((theme) => {
    const placedByUser = assignments
      .filter((row) => row.source === "user" && row.themeId === theme.id)
      .map((row) => channelNames.get(row.channelId))
      .filter((name): name is string => Boolean(name));
    return {
      slug: theme.slug,
      name: theme.name,
      description: theme.description,
      examples: [
        ...new Set([
          ...placedByUser,
          ...parseThemeExamples(theme.examplesJson),
        ]),
      ].slice(0, PROMPT_EXAMPLES),
    };
  });
}

/** Retries once when the answer is not the expected JSON. */
export async function askLlm<T>(
  messages: LlmMessage[],
  schema: z.ZodType<T>,
  options: ChatJsonOptions,
): Promise<T> {
  try {
    return await chatJson(messages, schema, options);
  } catch (error) {
    if (!(error instanceof LlmInvalidAnswerError)) throw error;
    logger.warn("themes.llm_invalid_answer_retry", {
      purpose: options.purpose,
    });
    return chatJson(messages, schema, options);
  }
}

export async function runThemePass(
  db: AppDb,
  userId: number,
  options: ThemePassOptions = {},
): Promise<ThemePassResult> {
  const result: ThemePassResult = {
    classified: 0,
    reclassified: 0,
    themesAdded: 0,
    skippedChannelIds: [],
  };
  const channels = listSubscribedChannels(db, userId);
  if (channels.length === 0) return result;

  const overrides: ProxySourceOverrides | undefined = getUserProxyOverrides(
    db,
    userId,
  );
  const contexts = new Map<string, Promise<ChannelContext>>();
  const contextOf = (channel: SubscribedChannel) => {
    let context = contexts.get(channel.channelId);
    if (!context) {
      context = loadChannelContext(
        db,
        channel.channelId,
        channel.name,
        overrides,
      );
      contexts.set(channel.channelId, context);
    }
    return context;
  };
  const loadContexts = (list: readonly SubscribedChannel[]) =>
    mapWithConcurrency(list, CONTEXT_CONCURRENCY, contextOf);
  const toPromptChannel = (
    channel: SubscribedChannel,
    context: ChannelContext,
  ): ChannelForPrompt => ({
    name: context.name,
    views: channel.views,
    description: context.description,
    titles: context.titles,
  });
  const describe = async (
    list: readonly SubscribedChannel[],
  ): Promise<ChannelForPrompt[]> => {
    const loaded = await loadContexts(list);
    return list.map((channel, index) =>
      toPromptChannel(channel, loaded[index] as ChannelContext),
    );
  };
  const channelNames = new Map(
    channels.map((channel) => [channel.channelId, channel.name]),
  );
  const report = (phase: ThemePassPhase, done: number, total: number) =>
    options.onProgress?.({ phase, done, total });
  const addThemes = (proposals: Parameters<typeof insertThemes>[2]) => {
    const added = insertThemes(db, userId, proposals, "ai");
    options.onDetails?.(
      added.map((theme) => ({
        type: "theme",
        name: theme.name,
        description: theme.description,
      })),
    );
    return added.length;
  };

  const themeRows = listUserThemes(db, userId);

  if (themeRows.length === 0 || options.rebuild) {
    report("taxonomy", 0, 1);
    const watched = channels.filter((channel) => channel.views > 0);
    const candidates = (
      watched.length >= TAXONOMY_MIN_WATCHED ? watched : channels
    )
      .slice()
      .sort(byViewsDesc)
      .slice(0, TAXONOMY_MAX_CHANNELS);
    const described = (await describe(candidates)).filter(
      (channel) => channel.titles.length > 0,
    );
    if (described.length < 3) {
      logger.info("themes.not_enough_channels", { userId });
      return result;
    }
    const kept = toPromptThemes(
      themeRows,
      readChannelThemes(db, userId),
      channelNames,
    );
    const answer = await askLlm(
      buildTaxonomyMessages(described, kept),
      themeProposalsSchema,
      {
        purpose: "themes.taxonomy",
        temperature: 0.4,
        reasoningEffort: "medium",
        maxTokens: 12_000,
      },
    );
    const proposals = normalizeThemeProposals(
      answer,
      themeRows,
      Math.max(TAXONOMY_MIN_NEW_THEMES, TAXONOMY_MAX_THEMES - themeRows.length),
    );
    if (proposals.length === 0 && themeRows.length === 0) {
      throw new LlmInvalidAnswerError(
        "The taxonomy answer has no usable theme",
      );
    }
    result.themesAdded += addThemes(proposals);
    report("taxonomy", 1, 1);
  }

  const classifyBatch = async (
    batch: readonly SubscribedChannel[],
    promptThemes: readonly ThemeForPrompt[],
    phase: "classify" | "reclassify",
  ): Promise<number> => {
    const loaded = await loadContexts(batch);
    const described = batch.map((channel, index) =>
      toPromptChannel(channel, loaded[index] as ChannelContext),
    );
    let answer: Record<string, unknown>;
    try {
      answer = await askLlm(
        buildClassificationMessages(promptThemes, described),
        classificationAnswerSchema,
        { purpose: "themes.classify", maxTokens: 5000 },
      );
    } catch (error) {
      if (!(error instanceof LlmInvalidAnswerError)) throw error;
      result.skippedChannelIds.push(
        ...batch.map((channel) => channel.channelId),
      );
      return 0;
    }
    // The user may merge or delete a theme while the LLM answers: the answer
    // maps onto the themes that exist now, a removed one reading as Other.
    const themesNow = listUserThemes(db, userId);
    const idBySlug = new Map(themesNow.map((theme) => [theme.slug, theme.id]));
    const nameBySlug = new Map(
      themesNow.map((theme) => [theme.slug, theme.name]),
    );
    const validSlugs = new Set(idBySlug.keys());
    const nameOf = (slug: string | null) =>
      slug === null ? null : (nameBySlug.get(slug) ?? null);
    const details: ThemeRunDetail[] = [];
    let saved = 0;
    batch.forEach((channel, index) => {
      const classification = normalizeClassification(
        answer[classificationKey(index)],
        validSlugs,
      );
      if (!classification) {
        result.skippedChannelIds.push(channel.channelId);
        return;
      }
      const written = saveAiClassification(db, userId, channel.channelId, {
        themeId:
          classification.themeSlug !== null
            ? (idBySlug.get(classification.themeSlug) ?? null)
            : null,
        secondaryThemeId:
          classification.secondarySlug !== null
            ? (idBySlug.get(classification.secondarySlug) ?? null)
            : null,
        confidence: classification.confidence,
        context: loaded[index]?.source ?? "name",
      });
      if (!written) return;
      saved++;
      details.push({
        type: "channel",
        channel: channel.name ?? channel.channelId,
        theme: nameOf(classification.themeSlug),
        secondary: nameOf(classification.secondarySlug),
        confidence: classification.confidence,
        phase,
      });
    });
    options.onDetails?.(details);
    return saved;
  };

  /** Themes as they stand now: a pass is long and the user may edit them. */
  const currentPromptThemes = () =>
    toPromptThemes(
      listUserThemes(db, userId),
      readChannelThemes(db, userId),
      channelNames,
    );

  const classified = new Set(
    readChannelThemes(db, userId).map((row) => row.channelId),
  );
  const pending = channels
    .filter(
      (channel) =>
        !classified.has(channel.channelId) &&
        !options.skipChannelIds?.has(channel.channelId),
    )
    .sort(byViewsDesc);
  const batches = chunk(pending, BATCH_SIZE);
  for (const [index, batch] of batches.entries()) {
    report("classify", index * BATCH_SIZE, pending.length);
    result.classified += await classifyBatch(
      batch,
      currentPromptThemes(),
      "classify",
    );
  }

  if (result.classified < MISSING_MIN_CLASSIFIED) return result;
  const rowsById = new Map(
    readChannelThemes(db, userId).map((row) => [row.channelId, row]),
  );
  const doubtful = channels
    .filter((channel) => {
      const row = rowsById.get(channel.channelId);
      return (
        row?.source === "ai" &&
        (row.themeId === null || (row.confidence ?? 0) < DOUBT_CONFIDENCE)
      );
    })
    .sort(byViewsDesc);
  const doubtfulWatched = doubtful.filter((channel) => channel.views > 0);
  if (
    doubtfulWatched.length < MISSING_MIN_DOUBTFUL_WATCHED &&
    doubtful.length < MISSING_MIN_DOUBTFUL
  ) {
    return result;
  }

  report("missing", 0, 1);
  const described = (await describe(doubtful))
    .filter((channel) => channel.titles.length > 0)
    .slice(0, MISSING_MAX_CHANNELS);
  if (described.length < 3) return result;
  let proposals: ReturnType<typeof normalizeThemeProposals>;
  try {
    const answer = await askLlm(
      buildMissingThemesMessages(currentPromptThemes(), described),
      themeProposalsSchema,
      {
        purpose: "themes.missing",
        temperature: 0.4,
        reasoningEffort: "medium",
        maxTokens: 8000,
      },
    );
    proposals = normalizeThemeProposals(
      answer,
      listUserThemes(db, userId),
      MISSING_MAX_THEMES,
    );
  } catch (error) {
    if (!(error instanceof LlmInvalidAnswerError)) throw error;
    logger.warn("themes.missing_themes_skipped", { userId });
    return result;
  }
  if (proposals.length === 0) return result;
  result.themesAdded += addThemes(proposals);

  const exampleNames = new Set(
    proposals.flatMap((proposal) =>
      proposal.examples.map((name) => name.toLowerCase()),
    ),
  );
  const doubtfulIds = new Set(doubtful.map((channel) => channel.channelId));
  const toReclassify = channels
    .filter(
      (channel) =>
        doubtfulIds.has(channel.channelId) ||
        exampleNames.has((channel.name ?? "").toLowerCase()),
    )
    .sort(byViewsDesc);
  const reclassifyBatches = chunk(toReclassify, BATCH_SIZE);
  for (const [index, batch] of reclassifyBatches.entries()) {
    report("reclassify", index * BATCH_SIZE, toReclassify.length);
    result.reclassified += await classifyBatch(
      batch,
      currentPromptThemes(),
      "reclassify",
    );
  }
  return result;
}
