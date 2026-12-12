import { HomeFeed } from "@/components/home/home-feed";
import { normalizeTrendingRegionStored } from "@/server/settings/profile";
import { getViewer } from "@/server/viewer";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string | string[] }>;
}) {
  const viewer = await getViewer();
  const region = normalizeTrendingRegionStored(viewer?.settings.trendingRegion);
  const { topic } = await searchParams;
  return (
    <HomeFeed
      region={region}
      signedIn={viewer !== null}
      topicId={typeof topic === "string" ? topic : null}
    />
  );
}
