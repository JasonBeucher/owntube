/** The local LLM is not configured, or could not be reached in time. */
export class LlmUnavailableError extends Error {
  readonly name = "LlmUnavailableError";

  constructor(message = "The local LLM is unavailable") {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** The local LLM answered, but not with the JSON that was asked for. */
export class LlmInvalidAnswerError extends Error {
  readonly name = "LlmInvalidAnswerError";

  constructor(message = "The local LLM answer is not usable") {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
