import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  LlmInvalidAnswerError,
  LlmUnavailableError,
} from "@/server/errors/llm-unavailable";
import {
  chatJson,
  extractJsonObject,
  isLlmEnabled,
  readLlmConfig,
} from "@/server/llm/client";

const answerSchema = z.object({ theme: z.string() });

function completion(content: string) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("readLlmConfig", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off without a base URL or a model", () => {
    vi.stubEnv("LLM_BASE_URL", "");
    vi.stubEnv("LLM_MODEL", "qwen");
    expect(isLlmEnabled()).toBe(false);
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "");
    expect(isLlmEnabled()).toBe(false);
  });

  it("is off when the base URL says disabled", () => {
    vi.stubEnv("LLM_BASE_URL", "disabled");
    vi.stubEnv("LLM_MODEL", "qwen");
    expect(readLlmConfig()).toBeNull();
  });

  it("trims the trailing slash and defaults the timeout", () => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1/");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubEnv("LLM_TIMEOUT_MS", "nope");
    expect(readLlmConfig()).toEqual({
      baseUrl: "http://llm:8080/v1",
      model: "qwen",
      timeoutMs: 300_000,
    });
  });
});

describe("extractJsonObject", () => {
  it("reads plain JSON", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
  });

  it("reads JSON wrapped in a fence or a sentence", () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJsonObject('Here it is: {"a":{"b":2}} done')).toEqual({
      a: { b: 2 },
    });
  });

  it("returns null when there is no object", () => {
    expect(extractJsonObject("no json here")).toBeNull();
  });
});

describe("chatJson", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_BASE_URL", "http://llm:8080/v1");
    vi.stubEnv("LLM_MODEL", "qwen");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("posts a JSON-mode completion and validates the answer", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(completion('{"theme":"tech"}'));
    const answer = await chatJson(
      [{ role: "user", content: "classify" }],
      answerSchema,
      { purpose: "test", reasoningEffort: "medium" },
    );
    expect(answer).toEqual({ theme: "tech" });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe("http://llm:8080/v1/chat/completions");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      model: "qwen",
      reasoning_effort: "medium",
      response_format: { type: "json_object" },
    });
  });

  it("throws LlmUnavailableError when the server is down or fails", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("ECONNREFUSED"));
    await expect(
      chatJson([], answerSchema, { purpose: "test" }),
    ).rejects.toBeInstanceOf(LlmUnavailableError);
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("busy", { status: 503 }),
    );
    await expect(
      chatJson([], answerSchema, { purpose: "test" }),
    ).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it("throws LlmInvalidAnswerError when the JSON does not match", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(completion('{"other":1}'));
    await expect(
      chatJson([], answerSchema, { purpose: "test" }),
    ).rejects.toBeInstanceOf(LlmInvalidAnswerError);
  });

  it("does not call the server when it is not configured", async () => {
    vi.stubEnv("LLM_BASE_URL", "");
    await expect(
      chatJson([], answerSchema, { purpose: "test" }),
    ).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(fetch).not.toHaveBeenCalled();
  });
});
