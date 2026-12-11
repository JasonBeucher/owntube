import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPage, authLinkClass } from "@/components/auth/auth-page";
import { RegisterForm } from "@/components/auth/credentials-form";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getViewer()) redirect("/");

  return (
    <AuthPage
      title="Create your account"
      description="It lives only on this owntube server. No Google account needed."
      footer={
        <p>
          Already have an account?{" "}
          <Link href="/login" className={authLinkClass}>
            Sign in
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthPage>
  );
}
