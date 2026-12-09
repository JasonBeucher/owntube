import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { VideoGrid } from "@/components/videos/video-grid";
import { auth } from "@/server/auth";
import { getDb } from "@/server/db/client";
import { trendingInputSchema } from "@/server/services/proxy.types";
import {
  getUserSettings,
  normalizeTrendingRegionStored,
} from "@/server/settings/profile";
import { createCaller } from "@/server/trpc/caller";

type TrendingPageProps = {
  searchParams: Promise<{ region?: string | string[] }>;
};

async function TrendingGrid({ region }: { region: string }) {
  const input = trendingInputSchema.parse({
    region: region.length === 2 ? region : "US",
    limit: 48,
  });
  const caller = await createCaller();
  const data = await caller.trending.list(input);
  return (
    <section className="space-y-4">
      <p className="text-xs text-[hsl(var(--muted-foreground))]">
        Source: {data.sourceUsed}
        {data.stale ? " · stale cache" : ""}
      </p>
      <VideoGrid videos={data.videos} />
    </section>
  );
}

/** Signed-in viewers default to the region saved in their settings. */
async function readSavedTrendingRegion(): Promise<string> {
  const session = await auth();
  const rawUserId = session?.user?.id;
  const userId =
    typeof rawUserId === "string" ? Number.parseInt(rawUserId, 10) : Number.NaN;
  if (!Number.isFinite(userId) || userId <= 0) return "US";
  return normalizeTrendingRegionStored(
    getUserSettings(getDb(), userId).trendingRegion,
  );
}

export default async function TrendingPage({
  searchParams,
}: TrendingPageProps) {
  const sp = await searchParams;
  const requestedRegion = typeof sp.region === "string" ? sp.region : undefined;
  const region = normalizeTrendingRegionStored(
    requestedRegion,
    await readSavedTrendingRegion(),
  );

  return (
    <main className="ot-page space-y-6">
      <PageHeader
        title="Explore"
        subtitle={
          <>
            Trending for region{" "}
            <span className="font-mono text-[hsl(var(--foreground))]">
              {region}
            </span>{" "}
            — use{" "}
            <code className="rounded bg-[hsl(var(--muted))] px-1.5 py-0.5 font-mono text-xs">
              ?region=FR
            </code>
            .
          </>
        }
      />
      <Suspense
        fallback={
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            Loading…
          </p>
        }
      >
        <TrendingGrid region={region} />
      </Suspense>
    </main>
  );
}
