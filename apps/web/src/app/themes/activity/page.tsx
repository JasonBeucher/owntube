import type { Metadata } from "next";
import { ThemeActivityView } from "@/components/themes/theme-activity-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "AI activity" };

export default async function ThemeActivityPage() {
  await requireViewer("/themes/activity");
  return <ThemeActivityView />;
}
