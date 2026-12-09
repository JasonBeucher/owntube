import Constants from "expo-constants";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { api, errorMessage, type Outputs } from "@/lib/api";
import { formatSpeed } from "@/lib/format";
import { PLAYBACK_SPEEDS, updatePrefs, usePrefs } from "@/lib/prefs";
import { invalidate, useQuery } from "@/lib/query";
import { useInitialFocus } from "@/lib/remote";
import { getInstanceUrl, setInstanceUrl, signOut } from "@/lib/session";
import { useOverlay } from "@/navigation";
import { colors, font, layout, space } from "@/theme";
import { Button } from "@/ui/Button";
import { CloudflareAccessForm } from "@/ui/cloudflare-access-form";
import {
  ConfirmSheet,
  type MenuItem,
  MenuRow,
  MenuSheet,
  Sheet,
  TextEntrySheet,
} from "@/ui/Sheet";
import { ErrorState, Loading, useRefreshErrorToast } from "@/ui/states";
import { toast } from "@/ui/toast";

type Settings = Outputs["settings"]["get"];
type Patch = Parameters<typeof api.settings.update.mutate>[0];
type Category = Settings["sponsorBlockCategories"][number];

const QUALITIES: {
  value: Settings["defaultPlaybackQuality"];
  label: string;
}[] = [
  { value: "best", label: "Auto (best)" },
  { value: "1080p", label: "1080p" },
  { value: "720p", label: "720p" },
  { value: "480p", label: "480p" },
  { value: "360p", label: "360p" },
  { value: "360p-muxed", label: "360p (fastest start)" },
];
const CAPTION_LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "nl", label: "Dutch" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
];
const REGIONS: { code: string; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "FR", label: "France" },
  { code: "DE", label: "Germany" },
  { code: "CA", label: "Canada" },
  { code: "BE", label: "Belgium" },
  { code: "CH", label: "Switzerland" },
  { code: "ES", label: "Spain" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "AU", label: "Australia" },
  { code: "JP", label: "Japan" },
  { code: "KR", label: "South Korea" },
  { code: "BR", label: "Brazil" },
  { code: "MX", label: "Mexico" },
  { code: "IN", label: "India" },
];
const CATEGORY_LABELS: Record<Category, string> = {
  sponsor: "Sponsor",
  selfpromo: "Self-promotion",
  interaction: "Interaction reminder",
  intro: "Intro",
  outro: "Outro",
  preview: "Preview / recap",
  hook: "Hook",
  filler: "Filler (aggressive)",
};

const onOff = (value: boolean) => (value ? "On" : "Off");

export function SettingsScreen() {
  const overlay = useOverlay();
  const prefs = usePrefs();
  const settings = useQuery(() => api.settings.get.query(), [], ["settings"]);
  const [instance, setInstance] = useState(getInstanceUrl());
  const initialFocus = useInitialFocus();
  useRefreshErrorToast(settings.error, settings.data !== undefined);

  const save = (patch: Patch, message?: string) =>
    api.settings.update
      .mutate(patch)
      .then(() => {
        invalidate("settings");
        if (message) toast(message);
      })
      .catch((error: unknown) => toast(errorMessage(error)));

  const choose = <T,>(
    title: string,
    options: { value: T; label: string }[],
    selected: T,
    onSelect: (value: T) => void,
  ) =>
    overlay.show(
      <MenuSheet
        title={title}
        items={options.map((option) => ({
          label: option.label,
          selected: option.value === selected,
          onSelect: () => onSelect(option.value),
        }))}
      />,
    );

  const configureCloudflare = () =>
    overlay.show(
      <Sheet title="Cloudflare Access" wide>
        <CloudflareAccessForm
          onSaved={() => {
            overlay.close();
            invalidate("settings");
            settings.refetch();
            toast("Cloudflare Access updated");
          }}
          onCancel={overlay.close}
        />
      </Sheet>,
    );

  if (settings.loading) return <Loading />;
  if (!settings.data) {
    return (
      <View style={styles.connectionError}>
        <ErrorState
          message={settings.error ?? "Settings unavailable."}
          onRetry={settings.refetch}
        />
        <Button label="Cloudflare Access" onPress={configureCloudflare} />
      </View>
    );
  }
  const data = settings.data;

  const sections: { title: string; items: MenuItem[] }[] = [
    {
      title: "Playback",
      items: [
        {
          label: "Default quality",
          icon: "high-definition-box",
          detail: QUALITIES.find((q) => q.value === data.defaultPlaybackQuality)
            ?.label,
          onSelect: () =>
            choose(
              "Default quality",
              QUALITIES,
              data.defaultPlaybackQuality,
              (value) => save({ defaultPlaybackQuality: value }),
            ),
        },
        {
          label: "Autoplay next video",
          icon: "play-circle-outline",
          detail: onOff(prefs.autoplay),
          onSelect: () => updatePrefs({ autoplay: !prefs.autoplay }),
        },
        {
          label: "Playback speed",
          icon: "speedometer",
          detail: formatSpeed(prefs.playbackSpeed),
          onSelect: () =>
            choose(
              "Playback speed",
              PLAYBACK_SPEEDS.map((speed) => ({
                value: speed,
                label: formatSpeed(speed),
              })),
              prefs.playbackSpeed,
              (value) => updatePrefs({ playbackSpeed: value }),
            ),
        },
        {
          label: "Captions",
          icon: "closed-caption-outline",
          detail:
            CAPTION_LANGUAGES.find(
              (lang) => lang.code === prefs.captionsLanguage,
            )?.label ??
            prefs.captionsLanguage ??
            "Off",
          onSelect: () =>
            choose(
              "Captions",
              [
                { value: null as string | null, label: "Off" },
                ...CAPTION_LANGUAGES.map((lang) => ({
                  value: lang.code as string | null,
                  label: lang.label,
                })),
              ],
              prefs.captionsLanguage,
              (value) => updatePrefs({ captionsLanguage: value }),
            ),
        },
      ],
    },
    {
      title: "SponsorBlock",
      items: [
        {
          label: "Skip sponsored segments",
          icon: "debug-step-over",
          detail: onOff(data.sponsorBlockEnabled),
          onSelect: () =>
            save({ sponsorBlockEnabled: !data.sponsorBlockEnabled }),
        },
        {
          label: "Skip automatically",
          icon: "fast-forward-outline",
          detail: data.sponsorBlockAutoSkip ? "On" : "Show a Skip button",
          onSelect: () =>
            save({ sponsorBlockAutoSkip: !data.sponsorBlockAutoSkip }),
        },
        {
          label: "Categories",
          icon: "format-list-checks",
          detail: `${data.sponsorBlockCategories.length} selected`,
          onSelect: () =>
            overlay.show(
              <CategoriesSheet
                initial={data.sponsorBlockCategories}
                onChange={(categories) =>
                  save({ sponsorBlockCategories: categories })
                }
              />,
            ),
        },
      ],
    },
    {
      title: "Content",
      items: [
        {
          label: "Trending region",
          icon: "earth",
          detail:
            REGIONS.find((region) => region.code === data.trendingRegion)
              ?.label ?? data.trendingRegion,
          onSelect: () =>
            choose(
              "Trending region",
              REGIONS.map((region) => ({
                value: region.code,
                label: region.label,
              })),
              data.trendingRegion,
              (value) => save({ trendingRegion: value }),
            ),
        },
        {
          label: "Hide members-only videos",
          icon: "eye-off-outline",
          detail: onOff(data.hideRestrictedVideos),
          onSelect: () =>
            save({ hideRestrictedVideos: !data.hideRestrictedVideos }),
        },
        {
          label: "Clear search history",
          icon: "history",
          detail: `${prefs.recentSearches.length}`,
          onSelect: () => {
            updatePrefs({ recentSearches: [] });
            toast("Search history cleared");
          },
        },
        {
          label: "Refresh feeds and recommendations",
          icon: "broom",
          onSelect: () =>
            api.settings.clearCaches
              .mutate()
              .then(() => {
                invalidate("history", "subscriptions", "library");
                toast("Feeds will refresh");
              })
              .catch((error: unknown) => toast(errorMessage(error))),
        },
      ],
    },
    {
      title: "Server",
      items: [
        {
          label: "owntube instance",
          icon: "server-network",
          detail: instance.replace(/^https?:\/\//, ""),
          onSelect: () =>
            overlay.show(
              <TextEntrySheet
                title="owntube instance"
                initialValue={instance}
                placeholder="http://192.168.1.10:3000"
                layout="url"
                submitLabel="Save"
                onSubmit={(value) =>
                  setInstanceUrl(value).then((saved) => {
                    setInstance(saved);
                    invalidate(
                      "settings",
                      "history",
                      "subscriptions",
                      "library",
                      "playlists",
                      "shares",
                    );
                    toast(`Using ${saved}`);
                  })
                }
              />,
            ),
        },
        {
          label: "Cloudflare Access",
          icon: "shield-lock-outline",
          onSelect: configureCloudflare,
        },
        {
          label: "Check connection",
          icon: "sync",
          onSelect: () => overlay.show(<ConnectionSheet />),
        },
        {
          label: "Sign out",
          icon: "logout",
          destructive: true,
          onSelect: () =>
            overlay.show(
              <ConfirmSheet
                title="Sign out of this TV?"
                confirmLabel="Sign out"
                destructive
                onConfirm={() => {
                  signOut();
                }}
              />,
            ),
        },
      ],
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.heading}>Settings</Text>
      {sections.map((section, sectionIndex) => (
        <Section key={section.title} title={section.title}>
          {section.items.map((item, index) => (
            <MenuRow
              key={item.label}
              item={item}
              hasTVPreferredFocus={
                initialFocus && sectionIndex === 0 && index === 0
              }
              onPress={item.onSelect}
            />
          ))}
        </Section>
      ))}
      <Text style={styles.footer}>
        owntube TV {Constants.expoConfig?.version ?? ""} • {instance}
      </Text>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

/** Multi-select that saves on every toggle and stays open. */
function CategoriesSheet({
  initial,
  onChange,
}: {
  initial: Category[];
  onChange: (categories: Category[]) => void;
}) {
  const [selected, setSelected] = useState<Category[]>(initial);
  const all = Object.keys(CATEGORY_LABELS) as Category[];
  return (
    <Sheet
      title="SponsorBlock categories"
      subtitle="Segments of these kinds get skipped."
    >
      {all.map((category, index) => {
        const isOn = selected.includes(category);
        return (
          <MenuRow
            key={category}
            item={{
              label: CATEGORY_LABELS[category],
              selected: isOn,
              onSelect: () => undefined,
            }}
            hasTVPreferredFocus={index === 0}
            onPress={() => {
              const next = isOn
                ? selected.filter((item) => item !== category)
                : [...selected, category];
              setSelected(next);
              onChange(next);
            }}
          />
        );
      })}
    </Sheet>
  );
}

function ConnectionSheet() {
  const check = useQuery(() => api.settings.checkInstances.query(), []);
  const overlay = useOverlay();
  const status = (ok: boolean | null | undefined) =>
    ok === null || ok === undefined
      ? "Not configured"
      : ok
        ? "Reachable"
        : "Unreachable";
  return (
    <Sheet title="Connection" subtitle={getInstanceUrl()}>
      {check.loading ? <Loading label="Checking upstreams" /> : null}
      {check.error ? <Text style={styles.note}>{check.error}</Text> : null}
      {check.data ? (
        <>
          <MenuRow
            item={{
              label: "owntube server",
              detail: "Reachable",
              icon: "server-network",
              onSelect: () => undefined,
            }}
            onPress={() => undefined}
          />
          <MenuRow
            item={{
              label: "Piped",
              detail: status(check.data.pipedOk),
              icon: "transit-connection-variant",
              onSelect: () => undefined,
            }}
            onPress={() => undefined}
          />
          <MenuRow
            item={{
              label: "Invidious",
              detail: status(check.data.invidiousOk),
              icon: "transit-connection-variant",
              onSelect: () => undefined,
            }}
            onPress={() => undefined}
          />
        </>
      ) : null}
      <MenuRow
        item={{ label: "Close", icon: "close", onSelect: overlay.close }}
        hasTVPreferredFocus
        onPress={overlay.close}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  connectionError: { flex: 1, alignItems: "center", paddingBottom: space.xxl },
  content: {
    paddingTop: space.xl,
    paddingBottom: space.xxl * 3,
    paddingHorizontal: layout.screenPadding,
    gap: space.lg,
    maxWidth: 720,
  },
  heading: { color: colors.text, fontSize: font.xxl, fontWeight: "800" },
  section: { gap: 2 },
  sectionTitle: {
    color: colors.textDim,
    fontSize: font.sm,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: space.xs,
    marginLeft: space.lg,
  },
  footer: {
    color: colors.textDim,
    fontSize: font.sm,
    fontFamily: font.mono,
    marginLeft: space.lg,
  },
  note: { color: colors.textMuted, fontSize: font.md },
});
