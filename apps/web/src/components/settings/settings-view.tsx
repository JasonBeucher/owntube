"use client";

import { AccountSection } from "@/components/settings/account-section";
import { AppearanceSection } from "@/components/settings/appearance-section";
import { DataSection } from "@/components/settings/data-section";
import { FeedsSection } from "@/components/settings/feeds-section";
import { PlaybackSection } from "@/components/settings/playback-section";
import {
  SettingsNav,
  type SettingsNavItem,
} from "@/components/settings/settings-nav";
import type {
  SettingsData,
  SettingsPatch,
} from "@/components/settings/settings-patch";
import { SourcesSection } from "@/components/settings/sources-section";
import {
  useSaveSettings,
  useSettingsData,
} from "@/components/settings/use-settings";

const SETTINGS_SECTIONS: readonly SettingsNavItem[] = [
  { id: "playback", label: "Playback" },
  { id: "home", label: "Home and feeds" },
  { id: "sources", label: "Sources" },
  { id: "appearance", label: "Appearance" },
  { id: "data", label: "Your data" },
  { id: "account", label: "Account" },
];

export function SettingsView({
  initial,
  email,
}: {
  initial: SettingsData;
  email: string | null;
}) {
  const settings = useSettingsData(initial);
  const { mutate } = useSaveSettings();
  const save = (patch: SettingsPatch, onError?: () => void) =>
    mutate(patch, onError ? { onError } : undefined);

  return (
    <div className="gutter w-full max-w-[1240px] pt-6 pb-10 lg:pt-9">
      <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
        Settings
      </h1>
      <div className="mt-4 lg:mt-8 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-12">
        <SettingsNav items={SETTINGS_SECTIONS} />
        <div className="mt-6 flex max-w-[860px] min-w-0 flex-col gap-11 lg:mt-0">
          <PlaybackSection settings={settings} save={save} />
          <FeedsSection settings={settings} save={save} />
          <SourcesSection settings={settings} />
          <AppearanceSection settings={settings} save={save} />
          <DataSection />
          <AccountSection email={email} />
        </div>
      </div>
    </div>
  );
}
