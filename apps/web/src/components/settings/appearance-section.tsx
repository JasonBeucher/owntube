"use client";

import type {
  SettingsData,
  SettingsPatch,
} from "@/components/settings/settings-patch";
import { SettingsSection } from "@/components/settings/settings-section";
import { IconCheck } from "@/components/ui/icons";
import {
  applyThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

const THEMES: readonly { value: ThemePreference; label: string }[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "Same as system" },
];

/** A tiny page drawn with the real tokens of one theme, whatever the current one is. */
function Preview({ theme }: { theme: ResolvedTheme }) {
  return (
    <span
      data-theme={theme}
      className="flex h-full min-w-0 flex-col gap-1.5 bg-bg p-2.5"
    >
      <span className="h-[26px] w-3/5 rounded-badge bg-raised" />
      <span className="h-2 w-4/5 rounded-badge bg-outline" />
      <span className="h-2 w-1/2 rounded-badge bg-outline" />
    </span>
  );
}

export function AppearanceSection({
  settings,
  save,
}: {
  settings: SettingsData;
  save: (patch: SettingsPatch, onError: () => void) => void;
}) {
  function choose(theme: ThemePreference) {
    const previous = settings.theme;
    if (theme === previous) return;
    applyThemePreference(theme);
    save({ theme }, () => applyThemePreference(previous));
  }

  return (
    <SettingsSection
      id="appearance"
      title="Appearance"
      intro="Dark is the default. Same as system follows your device, day and night."
    >
      <fieldset>
        <legend className="sr-only">Theme</legend>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {THEMES.map((option) => (
            <label
              key={option.value}
              className="group flex cursor-pointer flex-col gap-2.5 rounded-panel border-2 border-line bg-surface p-2 transition-colors hover:border-outline has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent sm:p-2.5"
            >
              <input
                type="radio"
                name="theme"
                value={option.value}
                checked={settings.theme === option.value}
                onChange={() => choose(option.value)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="block h-16 overflow-hidden rounded-card border border-line sm:h-[84px]"
              >
                {option.value === "system" ? (
                  <span className="grid h-full grid-cols-2">
                    <Preview theme="dark" />
                    <Preview theme="light" />
                  </span>
                ) : (
                  <Preview theme={option.value} />
                )}
              </span>
              <span className="flex items-start gap-1.5 px-1 pb-1 text-sm leading-snug font-bold sm:text-md">
                <span className="min-w-0 flex-1">{option.label}</span>
                <IconCheck
                  size={18}
                  className="hidden shrink-0 text-accent group-has-checked:block"
                />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </SettingsSection>
  );
}
