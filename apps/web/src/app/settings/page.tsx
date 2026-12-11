import type { Metadata } from "next";
import { SettingsView } from "@/components/settings/settings-view";
import { createCaller } from "@/server/trpc/caller";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer("/settings");
  const caller = await createCaller();
  const settings = await caller.settings.get();
  return <SettingsView initial={settings} email={viewer.email} />;
}
