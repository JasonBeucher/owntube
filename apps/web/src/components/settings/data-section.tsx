"use client";

import { type ChangeEvent, useId, useRef, useState } from "react";
import {
  type BackupSummary,
  datedFileName,
  readBackup,
} from "@/components/settings/backup-file";
import {
  SettingRow,
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { applyThemePreference } from "@/lib/theme";
import { trpc } from "@/trpc/react";

function downloadTextFile(text: string, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  // Revoking synchronously can cancel the download in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString("en-US")}\u00a0${value === 1 ? one : many}`;
}

type PickedBackup = { fileName: string; text: string; summary: BackupSummary };

type RestoreMode = "merge" | "replace";

const RESTORE_MODES: readonly {
  value: RestoreMode;
  label: string;
  description: string;
}[] = [
  {
    value: "merge",
    label: "Add to my data",
    description:
      "Keeps your history, likes and subscriptions, and adds the backup's.",
  },
  {
    value: "replace",
    label: "Replace my data",
    description: "Deletes your history, likes and subscriptions first.",
  },
];

function RestoreCard() {
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [picked, setPicked] = useState<PickedBackup | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [mode, setMode] = useState<RestoreMode>("merge");
  const [confirming, setConfirming] = useState(false);

  const restore = trpc.settings.importData.useMutation({
    onSuccess: async () => {
      setPicked(null);
      setConfirming(false);
      toast("Backup restored.");
      await Promise.all([
        utils.settings.invalidate(),
        utils.history.invalidate(),
        utils.interactions.invalidate(),
        utils.subscriptions.invalidate(),
        utils.feed.invalidate(),
      ]);
      // The backup brings its own settings, theme included.
      const settings = await utils.settings.get.fetch();
      applyThemePreference(settings.theme);
    },
    onError: () => setConfirming(false),
  });

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    restore.reset();
    const text = await file.text();
    const result = readBackup(text);
    if (!result.ok) {
      setPicked(null);
      setPickError(result.error);
      return;
    }
    setPickError(null);
    setPicked({ fileName: file.name, text, summary: result.summary });
  }

  function run() {
    if (!picked) return;
    restore.mutate({
      replaceExisting: mode === "replace",
      payloadJson: picked.text,
    });
  }

  const error = pickError
    ? pickError
    : restore.error
      ? "Couldn't restore this backup. The file may be damaged or incomplete."
      : null;

  return (
    <SettingsCard title="Restore a backup">
      <p className="-mt-1.5 text-sm leading-relaxed text-muted">
        Settings come from the backup too, sources and theme included.
      </p>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={(event) => void onFile(event)}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
      {picked ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1 rounded-card bg-raised px-4 py-3">
            <span className="font-mono text-sm break-all">
              {picked.fileName}
            </span>
            <span className="text-sm text-fg-2">
              {[
                count(
                  picked.summary.watched,
                  "watched video",
                  "watched videos",
                ),
                count(
                  picked.summary.reactions,
                  "rating or save",
                  "ratings and saves",
                ),
                count(
                  picked.summary.subscriptions,
                  "subscription",
                  "subscriptions",
                ),
              ].join(" · ")}
            </span>
            {picked.summary.exportedAt !== null ? (
              <span className="text-sm text-muted">
                Made on{" "}
                {new Date(picked.summary.exportedAt * 1000).toLocaleDateString(
                  "en-GB",
                  { day: "numeric", month: "long", year: "numeric" },
                )}
              </span>
            ) : null}
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">How to restore</legend>
            {RESTORE_MODES.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-card border border-line px-3.5 py-3 transition-colors hover:border-outline has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="restore-mode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => setMode(option.value)}
                  className="mt-0.5 size-5 shrink-0 accent-accent focus-visible:outline-none"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-md font-medium">{option.label}</span>
                  <span className="text-sm text-muted">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant={mode === "replace" ? "danger" : "primary"}
              disabled={restore.isPending}
              aria-describedby={error ? errorId : undefined}
              onClick={() => (mode === "replace" ? setConfirming(true) : run())}
            >
              {restore.isPending ? "Restoring…" : "Restore"}
            </Button>
            <Button
              variant="ghost"
              disabled={restore.isPending}
              onClick={() => {
                setPicked(null);
                restore.reset();
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button
            onClick={() => fileInputRef.current?.click()}
            aria-describedby={error ? errorId : undefined}
            className="max-sm:w-full"
          >
            Choose a backup file
          </Button>
        </div>
      )}
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-live">
          {error}
        </p>
      ) : null}
      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Replace your data?"
        description="Your history, likes and subscriptions are deleted, then the backup is restored. This can't be undone."
      >
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button
            variant="secondary"
            onClick={() => setConfirming(false)}
            className="max-sm:flex-1"
          >
            Keep my data
          </Button>
          <Button
            variant="danger"
            onClick={run}
            disabled={restore.isPending}
            className="max-sm:flex-1"
          >
            {restore.isPending ? "Replacing…" : "Replace my data"}
          </Button>
        </div>
      </Sheet>
    </SettingsCard>
  );
}

export function DataSection() {
  const utils = trpc.useUtils();
  const [exporting, setExporting] = useState<"backup" | "opml" | null>(null);

  const clearCaches = trpc.settings.clearCaches.useMutation({
    onSuccess: async (result) => {
      toast(
        `Cache cleared: ${count(result.clearedRows, "saved response", "saved responses")} removed.`,
      );
      await Promise.all([
        utils.feed.invalidate(),
        utils.trending.invalidate(),
        utils.shorts.invalidate(),
        utils.search.invalidate(),
        utils.video.invalidate(),
        utils.channel.invalidate(),
      ]);
    },
    onError: () => toast("Couldn't clear the cache. Try again."),
  });

  async function downloadBackup() {
    setExporting("backup");
    try {
      const data = await utils.client.settings.exportData.query();
      downloadTextFile(
        JSON.stringify(data, null, 2),
        datedFileName("backup", "json", new Date()),
        "application/json",
      );
    } catch {
      toast("Couldn't make the backup. Try again.");
    } finally {
      setExporting(null);
    }
  }

  async function downloadOpml() {
    setExporting("opml");
    try {
      const data = await utils.client.subscriptions.exportOpml.query();
      if (data.count === 0) {
        toast("You have no subscriptions to export yet.");
        return;
      }
      downloadTextFile(
        data.opml,
        datedFileName("subscriptions", "opml", new Date()),
        "text/x-opml",
      );
      toast(`Exported ${count(data.count, "subscription", "subscriptions")}.`);
    } catch {
      toast("Couldn't export your subscriptions. Try again.");
    } finally {
      setExporting(null);
    }
  }

  return (
    <SettingsSection
      id="data"
      title="Your data"
      intro="Everything owntube knows about you lives in this server's database. Take it with you, or bring it back."
    >
      <SettingsCard>
        <SettingRow
          label="Download a backup"
          description="Settings, watch history, likes, saves and subscriptions in one JSON file."
          wide
          control={({ descriptionId }) => (
            <Button
              onClick={() => void downloadBackup()}
              disabled={exporting !== null}
              aria-describedby={descriptionId}
              className="max-sm:w-full"
            >
              {exporting === "backup" ? "Preparing…" : "Download"}
            </Button>
          )}
        />
        <SettingRow
          label="Export subscriptions"
          description="An OPML file for NewPipe, FreeTube or a feed reader."
          wide
          control={({ descriptionId }) => (
            <Button
              onClick={() => void downloadOpml()}
              disabled={exporting !== null}
              aria-describedby={descriptionId}
              className="max-sm:w-full"
            >
              {exporting === "opml" ? "Preparing…" : "Export OPML"}
            </Button>
          )}
        />
      </SettingsCard>
      <RestoreCard />
      <SettingsCard>
        <SettingRow
          label="Clear the cache"
          description="Drops the videos, channels and searches this server saved from Piped and Invidious, for everyone, and rebuilds your Home. Use it when something looks out of date."
          wide
          control={({ descriptionId }) => (
            <Button
              onClick={() => clearCaches.mutate()}
              disabled={clearCaches.isPending}
              aria-describedby={descriptionId}
              className="max-sm:w-full"
            >
              {clearCaches.isPending ? "Clearing…" : "Clear cache"}
            </Button>
          )}
        />
      </SettingsCard>
    </SettingsSection>
  );
}
