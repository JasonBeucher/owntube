import type { Metadata } from "next";
import { WatchLaterView } from "@/components/library/watch-later-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Watch later" };

export default async function WatchLaterPage() {
  await requireViewer("/library/watch-later");
  return <WatchLaterView />;
}
