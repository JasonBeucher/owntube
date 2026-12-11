import { HomeFeed } from "@/components/home/home-feed";
import { normalizeTrendingRegionStored } from "@/server/settings/profile";
import { getViewer } from "@/server/viewer";

export default async function HomePage() {
  const viewer = await getViewer();
  const region = normalizeTrendingRegionStored(viewer?.settings.trendingRegion);
  return <HomeFeed region={region} signedIn={viewer !== null} />;
}
