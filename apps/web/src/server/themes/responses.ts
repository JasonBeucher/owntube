import { z } from "zod";
import { slugifyThemeName, uniqueThemeSlug } from "@/lib/home-theme-slug";
import { OTHER_THEME_ID } from "@/server/themes/prompts";

export const THEME_NAME_MAX_LENGTH = 40;
export const THEME_DESCRIPTION_MAX_LENGTH = 200;
const EXAMPLES_MAX = 12;

/** Names the LLM may still propose although the prompt forbids them. */
const RESERVED_NAMES = new Set(["autre", "other", "decouverte", "discovery"]);

export const themeProposalsSchema = z.object({
  themes: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        description: z.string().optional(),
        examples: z.array(z.string()).optional(),
      }),
    )
    .max(40),
});

export type ThemeProposals = z.infer<typeof themeProposalsSchema>;

export type ProposedTheme = {
  slug: string;
  name: string;
  description: string;
  examples: string[];
};

/** Comparison key of a theme name: accents, case and punctuation ignored. */
export function foldThemeName(name: string): string {
  return slugifyThemeName(name).replace(/-/g, "");
}

export function cleanThemeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/**
 * Turns proposed themes into rows to insert: names trimmed, reserved and
 * duplicate names dropped (also against the user's existing themes), unique
 * slugs, at most `max` themes.
 */
export function normalizeThemeProposals(
  answer: ThemeProposals,
  existing: readonly { slug: string; name: string }[],
  max: number,
): ProposedTheme[] {
  const takenSlugs = new Set([
    OTHER_THEME_ID,
    ...existing.map((theme) => theme.slug),
  ]);
  const takenNames = new Set(
    existing.map((theme) => foldThemeName(theme.name)),
  );
  const out: ProposedTheme[] = [];
  for (const proposal of answer.themes) {
    if (out.length >= max) break;
    const name = cleanThemeName(proposal.name);
    const folded = foldThemeName(name);
    if (
      !name ||
      name.length > THEME_NAME_MAX_LENGTH ||
      RESERVED_NAMES.has(folded) ||
      takenNames.has(folded)
    ) {
      continue;
    }
    const slug = uniqueThemeSlug(
      slugifyThemeName(proposal.id || name),
      takenSlugs,
    );
    takenSlugs.add(slug);
    takenNames.add(folded);
    out.push({
      slug,
      name,
      description: (proposal.description ?? "")
        .trim()
        .slice(0, THEME_DESCRIPTION_MAX_LENGTH),
      examples: [
        ...new Set(
          (proposal.examples ?? [])
            .map((example) => example.trim().slice(0, 100))
            .filter(Boolean),
        ),
      ].slice(0, EXAMPLES_MAX),
    });
  }
  return out;
}

export const classificationAnswerSchema = z.record(z.string(), z.unknown());

export type ChannelClassification = {
  /** Null is the "Other" group. */
  themeSlug: string | null;
  secondarySlug: string | null;
  confidence: number | null;
};

function readSlug(value: unknown, validSlugs: ReadonlySet<string>) {
  if (typeof value !== "string") return null;
  const slug = slugifyThemeName(value);
  return validSlugs.has(slug) ? slug : null;
}

function readConfidence(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseFloat(value)
        : Number.NaN;
  if (!Number.isFinite(number)) return null;
  return Math.min(1, Math.max(0, number));
}

/**
 * Reads one channel of a classification answer. An unknown theme goes to
 * "Other"; a second theme equal to the first, or without a first, is dropped.
 * Returns null when the answer has no entry for the channel.
 */
export function normalizeClassification(
  entry: unknown,
  validSlugs: ReadonlySet<string>,
): ChannelClassification | null {
  if (typeof entry !== "object" || entry === null) return null;
  const record = entry as Record<string, unknown>;
  const themeSlug = readSlug(record.theme, validSlugs);
  const secondary = readSlug(record.theme2, validSlugs);
  return {
    themeSlug,
    secondarySlug:
      themeSlug !== null && secondary !== themeSlug ? secondary : null,
    confidence: readConfidence(record.confidence),
  };
}

/**
 * Reads one video of a video classification answer: the theme's slug, or null
 * for "Other" (an unknown theme included). Undefined when the answer has no
 * entry for the video, which is then sorted again later.
 */
export function normalizeVideoTheme(
  entry: unknown,
  validSlugs: ReadonlySet<string>,
): string | null | undefined {
  // Some models wrap the id like a channel answer: {"theme": "id"}.
  const value =
    typeof entry === "object" && entry !== null
      ? (entry as Record<string, unknown>).theme
      : entry;
  if (typeof value !== "string" || !value.trim()) return undefined;
  return readSlug(value, validSlugs);
}
