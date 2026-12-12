import { CinemaFeed } from "@/components/cinema/cinema-feed";
import { normalizeTrendingRegionStored } from "@/server/settings/profile";
import { getViewer } from "@/server/viewer";

export default async function HomePage() {
  const viewer = await getViewer();
  const region = normalizeTrendingRegionStored(viewer?.settings.trendingRegion);
  return <CinemaFeed region={region} signedIn={viewer !== null} />;
}
