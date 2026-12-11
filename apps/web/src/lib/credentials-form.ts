import { trpcErrorCode } from "@/lib/trpc-error-code";

/** Bounds enforced by `auth.register` and the credentials provider. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;

export const SIGN_IN_REJECTED = "Email or password is incorrect.";
export const SERVER_UNREACHABLE = "Could not reach the server. Try again.";

export type CredentialsMode = "sign-in" | "register";

export type CredentialsErrors = {
  email?: string;
  password?: string;
};

/** Loose on purpose: the server's check is the authority, this catches typos. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Field messages shown under the inputs. Signing in only checks presence: a
 * short password simply fails, and saying why would describe the account.
 */
export function validateCredentials(
  input: { email: string; password: string },
  mode: CredentialsMode,
): CredentialsErrors {
  const errors: CredentialsErrors = {};
  const email = input.email.trim();
  if (!email) {
    errors.email = "Enter your email address.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter an email address like name@example.com.";
  }

  const { password } = input;
  if (!password) {
    errors.password =
      mode === "sign-in" ? "Enter your password." : "Choose a password.";
  } else if (mode === "register" && password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (mode === "register" && password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return errors;
}

export function hasCredentialsErrors(errors: CredentialsErrors): boolean {
  return Boolean(errors.email || errors.password);
}

export type CredentialsFailure = {
  /** Set when the message belongs under one input rather than the form. */
  field?: "email";
  message: string;
};

/** Validation failures carry raw Zod issues as their message, never shown as-is. */
export function describeRegisterFailure(error: unknown): CredentialsFailure {
  switch (trpcErrorCode(error)) {
    case "CONFLICT":
      return {
        field: "email",
        message: "An account already exists for this email.",
      };
    case "BAD_REQUEST":
      return {
        message: `Enter a valid email and a password of ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`,
      };
    case undefined:
      return { message: SERVER_UNREACHABLE };
    default:
      return { message: "Could not create your account. Try again." };
  }
}
