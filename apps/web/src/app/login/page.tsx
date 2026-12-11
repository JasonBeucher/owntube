import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage, authLinkClass } from "@/components/auth/auth-page";
import { LoginForm } from "@/components/auth/credentials-form";
import { safeCallbackPath } from "@/lib/callback-url";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}) {
  const callbackUrl = safeCallbackPath((await searchParams).callbackUrl);
  if (await getViewer()) redirect(callbackUrl);

  return (
    <AuthPage
      title="Sign in"
      description="Welcome back. Your history and recommendations stay on this server."
      footer={
        <p>
          New to owntube?{" "}
          <Link href="/register" className={authLinkClass}>
            Create an account
          </Link>
        </p>
      }
    >
      <LoginForm callbackUrl={callbackUrl} />
    </AuthPage>
  );
}
