"use client";

import { type ChangeEvent, useId, useRef, useState } from "react";
import {
  readTakeoutFile,
  type TakeoutContent,
} from "@/components/library/takeout-file";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { trpc } from "@/trpc/react";

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
}

type PickedFile = { fileName: string; text: string; content: TakeoutContent };

type ImportMode = "merge" | "replace";

const MODES: Record<
  TakeoutContent["kind"],
  readonly { value: ImportMode; label: string; description: string }[]
> = {
  history: [
    {
      value: "merge",
      label: "Add to my history",
      description:
        "Keeps what you watched here. Importing the same export twice adds it twice.",
    },
    {
      value: "replace",
      label: "Replace my history",
      description: "Deletes your owntube history first.",
    },
  ],
  subscriptions: [
    {
      value: "merge",
      label: "Add to my subscriptions",
      description:
        "Keeps the channels you follow and skips the ones already there.",
    },
    {
      value: "replace",
      label: "Replace my subscriptions",
      description: "Unsubscribes from every channel first.",
    },
  ],
};

function describeContent(content: TakeoutContent): string {
  return content.kind === "history"
    ? `Watch history · ${count(content.videos, "video", "videos")}`
    : `Subscriptions · ${count(content.channels, "channel", "channels")}`;
}

/**
 * Brings a Google Takeout export in: the viewer picks a file, checks what it
 * holds, chooses to add to or replace their data, then imports. Replacing
 * asks once more, since it can't be undone.
 */
export function TakeoutImport({ onImported }: { onImported?: () => void }) {
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [mode, setMode] = useState<ImportMode>("merge");
  const [confirming, setConfirming] = useState(false);

  function finish() {
    setPicked(null);
    setConfirming(false);
    setMode("merge");
    onImported?.();
  }

  const importHistory = trpc.takeout.importHistory.useMutation({
    onSuccess: async (result) => {
      finish();
      toast(
        `Imported ${count(result.imported, "video", "videos")} into your history.`,
      );
      await Promise.all([utils.history.invalidate(), utils.feed.invalidate()]);
    },
    onError: () => setConfirming(false),
  });
  const importSubscriptions = trpc.takeout.importSubscriptions.useMutation({
    onSuccess: async (result) => {
      finish();
      toast(
        `Imported ${count(result.imported, "subscription", "subscriptions")}.`,
      );
      await Promise.all([
        utils.subscriptions.invalidate(),
        utils.feed.invalidate(),
      ]);
    },
    onError: () => setConfirming(false),
  });
  const pending = importHistory.isPending || importSubscriptions.isPending;
  const failed = importHistory.isError || importSubscriptions.isError;

  function resetMutations() {
    importHistory.reset();
    importSubscriptions.reset();
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    resetMutations();
    const text = await file.text();
    const result = readTakeoutFile(text);
    if (!result.ok) {
      setPicked(null);
      setPickError(result.error);
      return;
    }
    setPickError(null);
    setMode("merge");
    setPicked({ fileName: file.name, text, content: result.content });
  }

  function run() {
    if (!picked) return;
    const replaceExisting = mode === "replace";
    if (picked.content.kind === "history") {
      importHistory.mutate({ payloadJson: picked.text, replaceExisting });
    } else {
      importSubscriptions.mutate({ payloadCsv: picked.text, replaceExisting });
    }
  }

  const error =
    pickError ??
    (failed
      ? "Couldn't import this file. It may be damaged or incomplete."
      : null);
  const kindLabel =
    picked?.content.kind === "subscriptions" ? "subscriptions" : "history";

  return (
    <div className="flex flex-col gap-3.5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.html,.htm,.csv,application/json,text/html,text/csv"
        onChange={(event) => void onFile(event)}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
      {picked ? (
        <>
          <div className="flex flex-col gap-1 rounded-card bg-raised px-4 py-3">
            <span className="font-mono text-sm break-all">
              {picked.fileName}
            </span>
            <span className="text-sm text-fg-2">
              {describeContent(picked.content)}
            </span>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">How to import</legend>
            {MODES[picked.content.kind].map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-card border border-line px-3.5 py-3 transition-colors hover:border-outline has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="takeout-mode"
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
              disabled={pending}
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
                resetMutations();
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
            aria-describedby={error ? errorId : undefined}
            className="max-sm:w-full"
          >
            Choose a Takeout file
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
        title={`Replace your ${kindLabel}?`}
        description={
          kindLabel === "history"
            ? "Your owntube history is deleted, then the export is imported. This can't be undone."
            : "You're unsubscribed from every channel, then the export is imported. This can't be undone."
        }
      >
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Button
            variant="secondary"
            onClick={() => setConfirming(false)}
            className="max-sm:flex-1"
          >
            Keep my {kindLabel}
          </Button>
          <Button
            variant="danger"
            onClick={run}
            disabled={pending}
            className="max-sm:flex-1"
          >
            {pending ? "Replacing…" : `Replace my ${kindLabel}`}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

/** Which Takeout files the import reads, for its intro. */
export function TakeoutIntro() {
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-fg-2">
      <p>
        Bring what you did on YouTube over. Export your YouTube data with Google
        Takeout, then pick one of its files:
      </p>
      <ul className="flex flex-col gap-1 text-muted">
        <li>
          <span className="font-mono text-fg-2">watch-history.json</span> or{" "}
          <span className="font-mono text-fg-2">.html</span> for your history
        </li>
        <li>
          <span className="font-mono text-fg-2">subscriptions.csv</span> for the
          channels you follow
        </li>
      </ul>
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
