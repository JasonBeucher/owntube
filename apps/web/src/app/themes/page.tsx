import type { Metadata } from "next";
import { ThemesView } from "@/components/themes/themes-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Themes" };

export default async function ThemesPage() {
  await requireViewer("/themes");
  return <ThemesView />;
}
