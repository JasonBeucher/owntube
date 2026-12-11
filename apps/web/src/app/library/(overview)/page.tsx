import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "My owntube" };

export default async function LibraryPage() {
  const viewer = await requireViewer("/library");
  return <LibraryView email={viewer.email} />;
}
