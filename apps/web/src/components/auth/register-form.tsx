"use client";

import { TRPCClientError } from "@trpc/client";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resolveSignInOutcome } from "@/lib/sign-in-result";
import { trpc } from "@/trpc/react";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 200;
const SIGN_IN_AFTER_REGISTER_FAILED =
  "Account created, but sign-in failed. Try signing in.";

/** Input validation failures carry raw Zod issues as message, never shown as-is. */
function describeRegisterError(error: unknown): string {
  if (error instanceof TRPCClientError && error.data?.code === "BAD_REQUEST") {
    return `Enter a valid email and a password of ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return error instanceof Error ? error.message : "Could not create account.";
}

export function RegisterForm() {
  const [error, setError] = useState<string | null>(null);
  // Covers register and the sign-in that follows, and stays set through the
  // redirect: re-enabling in between would let a second submit hit "account
  // already exists".
  const [submitting, setSubmitting] = useState(false);
  const mutation = trpc.auth.register.useMutation();

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        setError(null);
        const form = new FormData(event.currentTarget);
        const email = String(form.get("email") ?? "");
        const password = String(form.get("password") ?? "");
        try {
          await mutation.mutateAsync({ email, password });
        } catch (mutationError) {
          setError(describeRegisterError(mutationError));
          setSubmitting(false);
          return;
        }
        try {
          const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
            callbackUrl: "/",
          });
          if (resolveSignInOutcome(result).status === "success") {
            window.location.href = "/onboarding/taste";
            return;
          }
          setError(SIGN_IN_AFTER_REGISTER_FAILED);
        } catch {
          setError(SIGN_IN_AFTER_REGISTER_FAILED);
        }
        setSubmitting(false);
      }}
    >
      <Input type="email" name="email" placeholder="you@example.com" required />
      <Input
        type="password"
        name="password"
        placeholder={`Password (${PASSWORD_MIN_LENGTH}+ chars)`}
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
        required
      />
      {error ? (
        <p className="text-sm text-[hsl(var(--destructive))]" role="alert">
          {error}
        </p>
      ) : null}
      <Button className="w-full" type="submit" disabled={submitting}>
        {submitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
