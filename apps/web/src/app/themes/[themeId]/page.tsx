import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ThemeDetailView } from "@/components/themes/theme-detail-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Theme" };

export default async function ThemePage({
  params,
}: {
  params: Promise<{ themeId: string }>;
}) {
  const { themeId } = await params;
  await requireViewer(`/themes/${encodeURIComponent(themeId)}`);
  if (themeId === "other") return <ThemeDetailView themeId="other" />;
  const id = Number(themeId);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <ThemeDetailView themeId={id} />;
}
