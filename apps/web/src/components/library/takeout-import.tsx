"use client";

import { type ChangeEvent, useId, useRef, useState } from "react";
import {
  describeImportResult,
  describePart,
  describeReplace,
  partsIn,
  type TakeoutMode,
  type TakeoutPart,
} from "@/components/library/takeout-summary";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import {
  isEmptyTakeoutBundle,
  readTakeoutFiles,
  type TakeoutBundle,
  TakeoutReadError,
} from "@/lib/takeout-archive";
import { trpc } from "@/trpc/react";

type Picked = { fileNames: string[]; bundle: TakeoutBundle };

const MERGE_DESCRIPTION =
  "Skips what owntube already has, so importing the same export again changes nothing.";

const NOTHING_FOUND =
  "Nothing to import was found. Pick the .zip from Google Takeout, or its watch-history, subscriptions or playlist files.";

const OPTION_CARD =
  "flex cursor-pointer items-start gap-3 rounded-card border border-line px-3.5 py-3 transition-colors hover:border-outline has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";
const OPTION_INPUT =
  "mt-0.5 size-5 shrink-0 accent-accent focus-visible:outline-none";

function FileNames({ names }: { names: readonly string[] }) {
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  return (
    <div className="flex flex-col gap-0.5 rounded-card bg-raised px-4 py-3">
      {shown.map((name) => (
        <span key={name} className="font-mono text-sm break-all">
          {name}
        </span>
      ))}
      {more > 0 ? (
        <span className="text-sm text-muted">
          and {more} more {more === 1 ? "file" : "files"}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Brings a Google Takeout export in: the viewer picks the archive (or files
 * taken out of it), checks what it holds, chooses the parts and whether to
 * add to or replace their data, then imports. Replacing asks once more,
 * since it can't be undone.
 */
export function TakeoutImport({ onImported }: { onImported?: () => void }) {
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [reading, setReading] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<TakeoutPart>>(new Set());
  const [pickError, setPickError] = useState<string | null>(null);
  const [mode, setMode] = useState<TakeoutMode>("merge");
  const [confirming, setConfirming] = useState(false);

  const importTakeout = trpc.takeout.import.useMutation({
    onSuccess: async (result) => {
      setPicked(null);
      setConfirming(false);
      setMode("merge");
      onImported?.();
      toast(describeImportResult(result));
      await Promise.all([
        utils.history.invalidate(),
        utils.feed.invalidate(),
        utils.subscriptions.invalidate(),
        utils.playlists.invalidate(),
        utils.interactions.invalidate(),
      ]);
    },
    onError: () => setConfirming(false),
  });

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    importTakeout.reset();
    setPicked(null);
    setPickError(null);
    setReading(true);
    try {
      const bundle = await readTakeoutFiles(files);
      if (isEmptyTakeoutBundle(bundle)) {
        setPickError(NOTHING_FOUND);
        return;
      }
      setMode("merge");
      setSelected(new Set(partsIn(bundle)));
      setPicked({ fileNames: files.map((file) => file.name), bundle });
    } catch (error) {
      setPickError(
        error instanceof TakeoutReadError
          ? error.message
          : "These files couldn't be read. They may be damaged or incomplete.",
      );
    } finally {
      setReading(false);
    }
  }

  function toggle(part: TakeoutPart, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(part);
      else next.delete(part);
      return next;
    });
  }

  const parts = picked ? partsIn(picked.bundle) : [];
  const chosen = parts.filter((part) => selected.has(part));
  const replaceDescription = describeReplace(chosen);
  const modes: readonly {
    value: TakeoutMode;
    label: string;
    description: string;
  }[] = [
    {
      value: "merge",
      label: "Add to what's here",
      description: MERGE_DESCRIPTION,
    },
    {
      value: "replace",
      label: "Replace what's here",
      description: replaceDescription,
    },
  ];

  function run() {
    if (!picked) return;
    const { bundle } = picked;
    importTakeout.mutate({
      mode,
      history: selected.has("history") ? bundle.history : undefined,
      subscriptions: selected.has("subscriptions")
        ? bundle.subscriptions
        : undefined,
      playlists: selected.has("playlists") ? bundle.playlists : undefined,
      watchLater: selected.has("watchLater") ? bundle.watchLater : undefined,
    });
  }

  const pending = importTakeout.isPending;
  const error =
    pickError ??
    (importTakeout.isError
      ? "Couldn't import this export. Try again in a moment."
      : null);

  return (
    <div className="flex flex-col gap-3.5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".zip,.json,.html,.htm,.csv,application/zip,application/json,text/html,text/csv"
        onChange={(event) => void onFiles(event)}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
      {picked ? (
        <>
          <FileNames names={picked.fileNames} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg-2">
              What to import
            </legend>
            {parts.map((part) => {
              const { label, detail } = describePart(part, picked.bundle);
              return (
                <label key={part} className={OPTION_CARD}>
                  <input
                    type="checkbox"
                    checked={selected.has(part)}
                    onChange={(event) => toggle(part, event.target.checked)}
                    className={OPTION_INPUT}
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-md font-medium">{label}</span>
                    <span className="text-sm text-muted">{detail}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg-2">
              How to import
            </legend>
            {modes.map((option) => (
              <label key={option.value} className={OPTION_CARD}>
                <input
                  type="radio"
                  name="takeout-mode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => setMode(option.value)}
                  className={OPTION_INPUT}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-md font-medium">{option.label}</span>
                  {option.description ? (
                    <span className="text-sm text-muted">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant={mode === "replace" ? "danger" : "primary"}
              disabled={pending || chosen.length === 0}
              aria-describedby={error ? errorId : undefined}
              onClick={() => (mode === "replace" ? setConfirming(true) : run())}
              className="max-sm:flex-1"
            >
              {pending ? "Importing…" : "Import"}
            </Button>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setPicked(null);
                importTakeout.reset();
              }}
              className="max-sm:flex-1"
            >
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={reading}
            aria-describedby={error ? errorId : undefined}
            className="max-sm:w-full"
          >
            {reading ? "Reading the export…" : "Choose your Takeout export"}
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
        title="Replace what's here?"
        description={`${replaceDescription} Then the export is imported. This can't be undone.`}
      >
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button
            variant="secondary"
            onClick={() => setConfirming(false)}
            className="max-sm:flex-1"
          >
            Keep what's here
          </Button>
          <Button
            variant="danger"
            onClick={run}
            disabled={pending}
            className="max-sm:flex-1"
          >
            {pending ? "Replacing…" : "Replace"}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

/** What the import reads, for its intro. */
export function TakeoutIntro() {
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-fg-2">
      <p>
        Bring what you did on YouTube over. Export your YouTube data with Google
        Takeout as a <span className="font-mono">.zip</span>, then pick it here,
        every part of it if Google split the export.
      </p>
      <p className="text-muted">
        Your history, subscriptions, playlists and Watch later come in. Only the
        files owntube needs are read, so uploaded videos in the archive don't
        slow it down. You can also pick files taken out of the archive.
      </p>
    </div>
  );
}

/** The import as a card beside the history, on wide screens. */
export function TakeoutImportCard() {
  return (
    <section
      aria-labelledby="takeout-title"
      className="flex flex-col gap-4 rounded-panel bg-surface p-5 sm:p-[22px]"
    >
      <h2 id="takeout-title" className="font-display text-lg font-bold">
        Import from YouTube
      </h2>
      <TakeoutIntro />
      <TakeoutImport />
    </section>
  );
}

/** The import in a sheet, opened from the history on smaller screens. */
export function TakeoutImportSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title="Import from YouTube">
      <div className="flex flex-col gap-4 pt-1">
        <TakeoutIntro />
        <TakeoutImport onImported={onClose} />
      </div>
    </Sheet>
  );
}
