"use client";

import { signIn } from "next-auth/react";
import {
  type FormEvent,
  type InputHTMLAttributes,
  type Ref,
  useRef,
  useState,
} from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/ui/field";
import { IconEye, IconEyeOff } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { safeCallbackPath } from "@/lib/callback-url";
import {
  type CredentialsFailure,
  type CredentialsMode,
  describeRegisterFailure,
  hasCredentialsErrors,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SERVER_UNREACHABLE,
  SIGN_IN_REJECTED,
  validateCredentials,
} from "@/lib/credentials-form";
import { resolveSignInOutcome } from "@/lib/sign-in-result";
import { trpc } from "@/trpc/react";

type Credentials = { email: string; password: string };

function PasswordInput({
  inputRef,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  inputRef: Ref<HTMLInputElement>;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type={visible ? "text" : "password"}
        className="pr-12"
        {...props}
      />
      <IconButton
        label="Show password"
        aria-pressed={visible}
        variant="ghost"
        shape="square"
        className="absolute top-0 right-0 rounded-l-none text-muted hover:bg-transparent hover:text-fg"
        onClick={() => setVisible((shown) => !shown)}
      >
        {visible ? <IconEyeOff /> : <IconEye />}
      </IconButton>
    </div>
  );
}

/**
 * Email and password with inline validation. `onSubmit` resolves with what to
 * show when the attempt failed; on success it navigates away and resolves
 * with null, so the form stays busy until the next page lands.
 */
function CredentialsForm({
  mode,
  submitLabel,
  pendingLabel,
  onSubmit,
}: {
  mode: CredentialsMode;
  submitLabel: string;
  pendingLabel: string;
  onSubmit: (credentials: Credentials) => Promise<CredentialsFailure | null>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Field messages appear after the first submit, then follow the typing.
  const [validated, setValidated] = useState(false);
  const [failure, setFailure] = useState<CredentialsFailure | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const errors = validated
    ? validateCredentials({ email, password }, mode)
    : {};
  const emailError =
    errors.email ?? (failure?.field === "email" ? failure.message : undefined);
  const formError = failure && !failure.field ? failure.message : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const found = validateCredentials({ email, password }, mode);
    if (hasCredentialsErrors(found)) {
      setValidated(true);
      (found.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    setSubmitting(true);
    setFailure(null);
    const result = await onSubmit({ email: email.trim(), password });
    if (!result) return;
    setFailure(result);
    setSubmitting(false);
    if (result.field === "email") emailRef.current?.focus();
  };

  return (
    // POST so that a submit landing before hydration, which the browser sends
    // itself, never puts the password in the address bar and history.
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit}
    >
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Field label="Email" error={emailError}>
        {(control) => (
          <Input
            {...control}
            ref={emailRef}
            name="email"
            type="email"
            inputMode="email"
            autoComplete={mode === "sign-in" ? "username" : "email"}
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (failure?.field === "email") setFailure(null);
            }}
          />
        )}
      </Field>
      <Field
        label="Password"
        error={errors.password}
        hint={
          mode === "register" && !errors.password
            ? `At least ${PASSWORD_MIN_LENGTH} characters.`
            : undefined
        }
      >
        {(control) => (
          <PasswordInput
            {...control}
            inputRef={passwordRef}
            name="password"
            autoComplete={
              mode === "sign-in" ? "current-password" : "new-password"
            }
            maxLength={PASSWORD_MAX_LENGTH}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="mt-1 w-full"
        disabled={submitting}
      >
        {submitting ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  return (
    <CredentialsForm
      mode="sign-in"
      submitLabel="Sign in"
      pendingLabel="Signing in…"
      onSubmit={async ({ email, password }) => {
        try {
          const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
            callbackUrl,
          });
          const outcome = resolveSignInOutcome(result, callbackUrl);
          if (outcome.status === "failed") return { message: SIGN_IN_REJECTED };
          // A full load, so the server renders the shell for the new session.
          window.location.assign(safeCallbackPath(outcome.destination));
          return null;
        } catch {
          return { message: SERVER_UNREACHABLE };
        }
      }}
    />
  );
}

export function RegisterForm() {
  const register = trpc.auth.register.useMutation();
  return (
    <CredentialsForm
      mode="register"
      submitLabel="Create account"
      pendingLabel="Creating account…"
      onSubmit={async ({ email, password }) => {
        try {
          await register.mutateAsync({ email, password });
        } catch (error) {
          return describeRegisterFailure(error);
        }
        // The account exists from here on: a second submit would only hit
        // "already exists", so a failed sign-in points to the sign-in page.
        const signInFailed = {
          message:
            "Your account was created, but signing in failed. Try signing in.",
        };
        try {
          const result = await signIn("credentials", {
            email,
            password,
            redirect: false,
            callbackUrl: "/",
          });
          if (resolveSignInOutcome(result).status === "failed") {
            return signInFailed;
          }
          window.location.assign("/onboarding/taste");
          return null;
        } catch {
          return signInFailed;
        }
      }}
    />
  );
}
