import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/server/auth";
import { getDb } from "@/server/db/client";
import { type AppSettings, getUserSettings } from "@/server/settings/profile";

export type Viewer = {
  userId: number;
  email: string | null;
  settings: AppSettings;
};

/** The signed-in user for this request, read once per render. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  const userId = session?.user?.id
    ? Number.parseInt(session.user.id, 10)
    : Number.NaN;
  if (!Number.isFinite(userId)) return null;
  return {
    userId,
    email: session?.user?.email ?? null,
    settings: getUserSettings(getDb(), userId),
  };
});

/** For pages that only make sense with an account: sends visitors to sign in and back. */
export async function requireViewer(returnTo: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  return viewer;
}
