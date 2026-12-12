"use client";

import Link from "next/link";
import type {
  SettingsData,
  SettingsPatch,
} from "@/components/settings/settings-patch";
import {
  SettingRow,
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TRENDING_REGION_OPTIONS } from "@/lib/trending-regions";
import { trpc } from "@/trpc/react";

const REGIONS_BY_NAME = [...TRENDING_REGION_OPTIONS].sort((a, b) =>
  a.label.localeCompare(b.label, "en"),
);

/** The saved region stays selectable even when it is not in the list. */
function regionOptions(current: string) {
  return REGIONS_BY_NAME.some((region) => region.code === current)
    ? REGIONS_BY_NAME
    : [{ code: current, label: current }, ...REGIONS_BY_NAME];
}

/** Themes on Home: a link when the server has a local AI, how to add one otherwise. */
function ThemesRow() {
  const status = trpc.themes.status.useQuery();
  if (!status.data) return null;
  if (!status.data.enabled) {
    return (
      <SettingRow
        label="Themes"
        description="Set LLM_BASE_URL and LLM_MODEL on the server to let a local AI sort the channels you follow into rows on Home."
        control={() => null}
      />
    );
  }
  return (
    <SettingRow
      label="Themes"
      description={`Your local AI sorts the channels you follow into rows on Home. ${status.data.themeCount} theme${status.data.themeCount === 1 ? "" : "s"}, ${status.data.classifiedCount} of ${status.data.subscriptionCount} channels sorted.`}
      wide
      control={({ descriptionId }) => (
        <Button
          asChild
          variant="secondary"
          className="max-sm:w-full"
          aria-describedby={descriptionId}
        >
          <Link href="/themes">Manage themes</Link>
        </Button>
      )}
    />
  );
}

export function FeedsSection({
  settings,
  save,
}: {
  settings: SettingsData;
  save: (patch: SettingsPatch) => void;
}) {
  return (
    <SettingsSection
      id="home"
      title="Home and feeds"
      intro="What owntube picks for you, and what it leaves out."
    >
      <SettingsCard>
        <SettingRow
          label="Region"
          description="Trending videos and Shorts are chosen for this country."
          wide
          control={({ labelId, descriptionId }) => (
            <Select
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              className="w-full sm:w-64"
              value={settings.trendingRegion}
              onChange={(event) =>
                save({ trendingRegion: event.currentTarget.value })
              }
            >
              {regionOptions(settings.trendingRegion).map((region) => (
                <option key={region.code} value={region.code}>
                  {region.label}
                </option>
              ))}
            </Select>
          )}
        />
        <SettingRow
          label="Hide members-only videos"
          description="Leaves out videos reserved for a channel's members, on Home and in Subscriptions."
          control={({ labelId, descriptionId }) => (
            <Switch
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              checked={settings.hideRestrictedVideos}
              onCheckedChange={(checked) =>
                save({ hideRestrictedVideos: checked })
              }
            />
          )}
        />
        <SettingRow
          label="Your interests"
          description="Pick topics and rate a few videos to steer Home. Likes, dislikes and saves count too."
          wide
          control={({ descriptionId }) => (
            <Button
              asChild
              variant="secondary"
              className="max-sm:w-full"
              aria-describedby={descriptionId}
            >
              <Link href="/onboarding/taste?manual=1">Refine interests</Link>
            </Button>
          )}
        />
        <ThemesRow />
      </SettingsCard>
    </SettingsSection>
  );
}
