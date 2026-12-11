import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TasteOnboarding } from "@/components/onboarding/taste-onboarding";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Set up your Home" };

/**
 * Shown once after registering; `?manual=1` (from Settings) reopens it after
 * it was finished or skipped.
 */
export default async function TasteOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ manual?: string | string[] }>;
}) {
  const { manual: manualParam } = await searchParams;
  const manual =
    (typeof manualParam === "string" ? manualParam : manualParam?.[0]) === "1";
  const viewer = await requireViewer(
    manual ? "/onboarding/taste?manual=1" : "/onboarding/taste",
  );
  const { settings } = viewer;
  if (
    !manual &&
    (typeof settings.tasteOnboardingCompletedAt === "number" ||
      typeof settings.tasteOnboardingSkippedAt === "number")
  ) {
    redirect("/");
  }

  return (
    <TasteOnboarding
      manual={manual}
      initial={{
        trendingRegion: settings.trendingRegion,
        pipedBaseUrl: settings.pipedBaseUrl ?? "",
        invidiousBaseUrl: settings.invidiousBaseUrl ?? "",
        topics: settings.tasteKeywords,
      }}
    />
  );
}
