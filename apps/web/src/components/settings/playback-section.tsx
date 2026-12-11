"use client";

import type {
  SettingsData,
  SettingsPatch,
} from "@/components/settings/settings-patch";
import {
  SettingRow,
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-section";
import { Chip } from "@/components/ui/chip";
import { IconCheck } from "@/components/ui/icons";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_PLAYBACK_QUALITY_SELECT_OPTIONS,
  defaultPlaybackQualitySchema,
} from "@/lib/default-playback-quality";
import {
  SPONSORBLOCK_ALL_CATEGORIES,
  SPONSORBLOCK_CATEGORY_LABELS,
} from "@/lib/sponsorblock";
import { toggleSponsorBlockCategory } from "@/lib/sponsorblock-prefs";

export function PlaybackSection({
  settings,
  save,
}: {
  settings: SettingsData;
  save: (patch: SettingsPatch) => void;
}) {
  const sponsorOn = settings.sponsorBlockEnabled;
  const categories = settings.sponsorBlockCategories;

  return (
    <SettingsSection
      id="playback"
      title="Playback"
      intro="Saved to your account and applied to the next video you open."
    >
      <SettingsCard>
        <SettingRow
          label="Default quality"
          description="Videos start at this quality when the source offers it. You can still change it in the player."
          wide
          control={({ labelId, descriptionId }) => (
            <Select
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              className="w-full sm:w-64"
              value={settings.defaultPlaybackQuality}
              onChange={(event) => {
                const parsed = defaultPlaybackQualitySchema.safeParse(
                  event.currentTarget.value,
                );
                if (parsed.success) {
                  save({ defaultPlaybackQuality: parsed.data });
                }
              }}
            >
              {DEFAULT_PLAYBACK_QUALITY_SELECT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        />
        <SettingRow
          label="Open videos in theater mode"
          description="A wider player, with the details below it. Pressing T in the player overrides this on that device."
          control={({ labelId, descriptionId }) => (
            <Switch
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              checked={settings.defaultCinemaMode}
              onCheckedChange={(checked) =>
                save({ defaultCinemaMode: checked })
              }
            />
          )}
        />
      </SettingsCard>

      <SettingsCard title="SponsorBlock">
        <p className="-mt-1.5 text-sm leading-relaxed text-muted">
          Segments marked by the{" "}
          <a
            href="https://sponsor.ajay.app"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-reason hover:underline"
          >
            SponsorBlock
          </a>{" "}
          community: sponsors, intros, reminders to subscribe.
        </p>
        <SettingRow
          label="Show segments"
          description="Marks them on the progress bar."
          control={({ labelId, descriptionId }) => (
            <Switch
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              checked={sponsorOn}
              onCheckedChange={(checked) =>
                save({ sponsorBlockEnabled: checked })
              }
            />
          )}
        />
        <SettingRow
          label="Skip them automatically"
          description="Otherwise a Skip button appears when one starts."
          control={({ labelId, descriptionId }) => (
            <Switch
              aria-labelledby={labelId}
              aria-describedby={descriptionId}
              checked={settings.sponsorBlockAutoSkip}
              disabled={!sponsorOn}
              onCheckedChange={(checked) =>
                save({ sponsorBlockAutoSkip: checked })
              }
            />
          )}
        />
        <fieldset
          disabled={!sponsorOn}
          className="flex flex-col gap-3 border-t border-line pt-3.5 disabled:opacity-50"
        >
          <legend className="float-left mb-3 text-md font-medium">
            Segment types
          </legend>
          <div className="clear-left flex flex-wrap gap-2">
            {SPONSORBLOCK_ALL_CATEGORIES.map((category) => {
              const selected = categories.includes(category);
              // The server falls back to the defaults on an empty list, so the last one stays.
              const isLast = selected && categories.length === 1;
              return (
                <Chip
                  key={category}
                  selected={selected}
                  disabled={isLast}
                  onClick={() =>
                    save({
                      sponsorBlockCategories: toggleSponsorBlockCategory(
                        categories,
                        category,
                      ),
                    })
                  }
                  className="disabled:cursor-default"
                >
                  {selected ? <IconCheck size={16} /> : null}
                  {SPONSORBLOCK_CATEGORY_LABELS[category]}
                </Chip>
              );
            })}
          </div>
          {categories.length === 1 ? (
            <p className="text-sm text-muted">
              Keep at least one type, or turn segments off.
            </p>
          ) : null}
        </fieldset>
      </SettingsCard>
    </SettingsSection>
  );
}
