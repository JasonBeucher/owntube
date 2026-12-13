import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { normalizeUpstreamBaseUrl } from "@/lib/upstream-base-url";
import {
  LlmInvalidAnswerError,
  LlmUnavailableError,
} from "@/server/errors/llm-unavailable";

/**
 * Client for a local, OpenAI-compatible chat completions server (llama.cpp,
 * Ollama, LM Studio…). It is off unless `LLM_BASE_URL` and `LLM_MODEL` are set;
 * nothing leaves the network the user configured.
 */

const DEFAULT_TIMEOUT_MS = 300_000;

export type LlmConfig = {
  /** Base URL including the API prefix, e.g. `http://192.168.1.89:8080/v1`. */
  baseUrl: string;
  model: string;
  timeoutMs: number;
};

export function readLlmConfig(): LlmConfig | null {
  const baseUrl = normalizeUpstreamBaseUrl(process.env.LLM_BASE_URL);
  const model = process.env.LLM_MODEL?.trim() ?? "";
  if (!baseUrl || !model) return null;
  const timeoutMs = Number.parseInt(process.env.LLM_TIMEOUT_MS ?? "", 10);
  return {
    baseUrl,
    model,
    timeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs > 0
        ? timeoutMs
        : DEFAULT_TIMEOUT_MS,
  };
}

export function isLlmEnabled(): boolean {
  return readLlmConfig() !== null;
}

export type LlmMessage = { role: "system" | "user"; content: string };

/** What the LLM answered within a tracked piece of work. */
export type LlmUsage = {
  calls: number;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
};

export function emptyLlmUsage(): LlmUsage {
  return { calls: 0, durationMs: 0, promptTokens: 0, completionTokens: 0 };
}

const usageScope = new AsyncLocalStorage<LlmUsage>();

/**
 * Runs `work`, adding every LLM answer it waits for to `usage`. The object
 * is filled as the work goes, so it holds the cost of a failed run too.
 */
export function trackLlmUsage<T>(
  usage: LlmUsage,
  work: () => Promise<T>,
): Promise<T> {
  return usageScope.run(usage, work);
}

export type ChatJsonOptions = {
  /** Short name of the call, for the logs. */
  purpose: string;
  temperature?: number;
  /** Honoured by reasoning models; other servers ignore it. */
  reasoningEffort?: "low" | "medium" | "high";
  maxTokens?: number;
};

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullish() }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
    })
    .optional(),
});

/**
 * Parses the JSON object of an answer. Servers that ignore `response_format`
 * may wrap it in a Markdown fence or a sentence, so the outermost braces are
 * tried as a last resort.
 */
export function extractJsonObject(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Sends one chat completion asking for a JSON object and validates it.
 * Throws `LlmUnavailableError` when the server cannot be used, and
 * `LlmInvalidAnswerError` when it answers something else than the schema.
 */
export async function chatJson<T>(
  messages: readonly LlmMessage[],
  schema: z.ZodType<T>,
  options: ChatJsonOptions,
): Promise<T> {
  const config = readLlmConfig();
  if (!config) {
    throw new LlmUnavailableError("LLM_BASE_URL and LLM_MODEL are not set");
  }
  const startedAt = Date.now();
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.2,
        reasoning_effort: options.reasoningEffort ?? "low",
        max_tokens: options.maxTokens ?? 4000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(config.timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    throw new LlmUnavailableError(`LLM request failed: ${errorMessage(error)}`);
  }
  if (!response.ok) {
    throw new LlmUnavailableError(`LLM answered HTTP ${response.status}`);
  }
  const completion = completionSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!completion.success) {
    throw new LlmInvalidAnswerError("LLM answer has no message");
  }
  const usage = completion.data.usage;
  const durationMs = Date.now() - startedAt;
  logger.info("llm.request", {
    purpose: options.purpose,
    durationMs,
    promptTokens: usage?.prompt_tokens,
    completionTokens: usage?.completion_tokens,
  });
  const tracked = usageScope.getStore();
  if (tracked) {
    tracked.calls++;
    tracked.durationMs += durationMs;
    tracked.promptTokens += usage?.prompt_tokens ?? 0;
    tracked.completionTokens += usage?.completion_tokens ?? 0;
  }
  const parsed = schema.safeParse(
    extractJsonObject(completion.data.choices[0]?.message.content ?? ""),
  );
  if (!parsed.success) {
    throw new LlmInvalidAnswerError(
      `LLM answer for ${options.purpose} does not match the expected JSON`,
    );
  }
  return parsed.data;
}
