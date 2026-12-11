import { TRPCClientError } from "@trpc/client";
import { describe, expect, it } from "vitest";
import {
  describeRegisterFailure,
  hasCredentialsErrors,
  SERVER_UNREACHABLE,
  validateCredentials,
} from "@/lib/credentials-form";

function trpcError(code: string, message = "raw server message") {
  return new TRPCClientError(message, {
    result: { error: { code: -32600, message, data: { code } } },
  });
}

describe("validateCredentials", () => {
  it("accepts a well-formed pair in both modes", () => {
    const input = { email: "  ada@example.com ", password: "correct horse" };
    expect(validateCredentials(input, "sign-in")).toEqual({});
    expect(validateCredentials(input, "register")).toEqual({});
  });

  it("asks for missing values", () => {
    expect(
      validateCredentials({ email: " ", password: "" }, "sign-in"),
    ).toEqual({
      email: "Enter your email address.",
      password: "Enter your password.",
    });
    expect(
      validateCredentials({ email: "", password: "" }, "register").password,
    ).toBe("Choose a password.");
  });

  it("flags an address without a domain", () => {
    expect(
      validateCredentials({ email: "ada@example", password: "x" }, "sign-in")
        .email,
    ).toBe("Enter an email address like name@example.com.");
  });

  it("checks the password length only when registering", () => {
    const short = { email: "ada@example.com", password: "1234567" };
    expect(validateCredentials(short, "sign-in")).toEqual({});
    expect(validateCredentials(short, "register").password).toBe(
      "Use at least 8 characters.",
    );
    const long = { email: "ada@example.com", password: "x".repeat(201) };
    expect(validateCredentials(long, "register").password).toBe(
      "Use at most 200 characters.",
    );
    const exact = { email: "ada@example.com", password: "12345678" };
    expect(validateCredentials(exact, "register")).toEqual({});
  });
});

describe("hasCredentialsErrors", () => {
  it("is true only when a field has a message", () => {
    expect(hasCredentialsErrors({})).toBe(false);
    expect(hasCredentialsErrors({ password: "Choose a password." })).toBe(true);
  });
});

describe("describeRegisterFailure", () => {
  it("puts an existing account under the email field", () => {
    expect(describeRegisterFailure(trpcError("CONFLICT"))).toEqual({
      field: "email",
      message: "An account already exists for this email.",
    });
  });

  it("never shows raw validation issues", () => {
    const failure = describeRegisterFailure(
      trpcError("BAD_REQUEST", '[{"code":"invalid_string"}]'),
    );
    expect(failure.field).toBeUndefined();
    expect(failure.message).toBe(
      "Enter a valid email and a password of 8 to 200 characters.",
    );
  });

  it("reports a request that got no answer as unreachable", () => {
    expect(
      describeRegisterFailure(new TRPCClientError("Failed to fetch")),
    ).toEqual({ message: SERVER_UNREACHABLE });
    expect(describeRegisterFailure(new Error("boom"))).toEqual({
      message: SERVER_UNREACHABLE,
    });
  });

  it("keeps other server failures generic", () => {
    expect(
      describeRegisterFailure(trpcError("INTERNAL_SERVER_ERROR")).message,
    ).toBe("Could not create your account. Try again.");
  });
});
