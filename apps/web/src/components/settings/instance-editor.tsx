"use client";

import { type FormEvent, useEffect, useState } from "react";
import { HealthPill } from "@/components/settings/health-pill";
import {
  draftFromSaved,
  type InstanceDraft,
  instancePatch,
  normalizeInstanceUrl,
  resolveDraft,
  SOURCE_NAMES,
  type SourceKind,
} from "@/components/settings/instance-draft";
import { describeInstanceHealth } from "@/components/settings/source-health";
import { useSaveSettings } from "@/components/settings/use-settings";
import { Button, IconButton } from "@/components/ui/button";
import { IconPlus, IconTrash } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { MAX_UPSTREAM_INSTANCES_PER_SOURCE } from "@/lib/upstream-instances";
import type { InstanceSourceRow } from "@/server/services/proxy";
import type { UpstreamHealthSnapshot } from "@/server/services/upstream-health";
import { trpc } from "@/trpc/react";

function serverDefaultLabel(source: InstanceSourceRow): string {
  if (source.envDisabled) return "turned off";
  return source.envRaw ?? "not set";
}

function nextRowId(draft: InstanceDraft): number {
  return Math.max(-1, ...draft.rows.map((row) => row.id)) + 1;
}

/**
 * Edits one source's instance list inside the Sources sheet. Mounted fresh
 * each time the sheet opens, so it always starts from the saved list.
 */
export function InstanceEditor({
  kind,
  source,
  savedUrls,
  savedPreferred,
  onDone,
}: {
  kind: SourceKind;
  source: InstanceSourceRow;
  savedUrls: string[];
  savedPreferred: string | undefined;
  /** Called after a successful save, with the sheet still open. */
  onDone: () => void;
}) {
  const utils = trpc.useUtils();
  const save = useSaveSettings();
  const name = SOURCE_NAMES[kind];
  const [draft, setDraft] = useState(() =>
    draftFromSaved(savedUrls, savedPreferred),
  );
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [tested, setTested] = useState<Map<string, UpstreamHealthSnapshot>>(
    () => new Map(),
  );
  const [testing, setTesting] = useState(false);
  const [focusRowId, setFocusRowId] = useState<number | null>(null);

  useEffect(() => {
    if (focusRowId === null) return;
    document.getElementById(`instance-${kind}-${focusRowId}`)?.focus();
    setFocusRowId(null);
  }, [focusRowId, kind]);

  const filledRows = draft.rows.filter((row) => row.url.trim());
  const preferredId =
    draft.preferredId !== null &&
    filledRows.some((row) => row.id === draft.preferredId)
      ? draft.preferredId
      : (filledRows[0]?.id ?? null);
  const canAdd =
    draft.rows.length < MAX_UPSTREAM_INSTANCES_PER_SOURCE &&
    draft.rows.every((row) => row.url.trim());

  function clearError(id: number) {
    setErrors((current) => {
      if (!(id in current)) return current;
      const { [id]: _removed, ...rest } = current;
      return rest;
    });
  }

  function updateRow(id: number, url: string) {
    setDraft((current) => ({
      ...current,
      rows: current.rows.map((row) => (row.id === id ? { ...row, url } : row)),
    }));
    clearError(id);
  }

  function removeRow(id: number) {
    const index = draft.rows.findIndex((row) => row.id === id);
    const remaining = draft.rows.filter((row) => row.id !== id);
    const rows =
      remaining.length > 0 ? remaining : [{ id: nextRowId(draft), url: "" }];
    setDraft({
      rows,
      preferredId: draft.preferredId === id ? null : draft.preferredId,
    });
    clearError(id);
    // The remove button disappears with its row; focus goes to the row now in its place.
    setFocusRowId(rows[Math.min(index, rows.length - 1)]?.id ?? null);
  }

  function addRow() {
    const id = nextRowId(draft);
    setDraft({ ...draft, rows: [...draft.rows, { id, url: "" }] });
    setFocusRowId(id);
  }

  function checkedDraft() {
    const result = resolveDraft({ ...draft, preferredId });
    if (!result.ok) {
      setErrors(result.errors);
      const firstId = Object.keys(result.errors)[0];
      document.getElementById(`instance-${kind}-${firstId}`)?.focus();
      return null;
    }
    return result;
  }

  async function test() {
    const result = checkedDraft();
    if (!result || result.urls.length === 0) return;
    setTesting(true);
    try {
      const response = await utils.client.settings.checkInstances.query(
        instancePatch(kind, result.urls, result.preferredUrl),
      );
      setTested(
        new Map(
          response.instanceSources[kind].health.map((health) => [
            health.url ?? "",
            health,
          ]),
        ),
      );
    } catch {
      toast("Couldn't test these instances. Try again.");
    } finally {
      setTesting(false);
    }
  }

  async function persist(urls: string[], preferredUrl: string | undefined) {
    try {
      await save.mutateAsync(instancePatch(kind, urls, preferredUrl));
    } catch {
      // The save hook already told the viewer.
      return;
    }
    toast(
      urls.length > 0
        ? `${name} instances saved.`
        : `${name} now uses the server default.`,
    );
    onDone();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = checkedDraft();
    if (result) void persist(result.urls, result.preferredUrl);
  }

  const showPreferred = filledRows.length > 1;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Server default:{" "}
        <code className="font-mono break-all text-fg-2">
          {serverDefaultLabel(source)}
        </code>
      </p>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{name} instance addresses</legend>
        {draft.rows.map((row, index) => {
          const error = errors[row.id];
          const health = tested.get(normalizeInstanceUrl(row.url));
          const view = health ? describeInstanceHealth(health, null) : null;
          const inputId = `instance-${kind}-${row.id}`;
          const messageId = `${inputId}-message`;
          return (
            <div key={row.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                {showPreferred ? (
                  <input
                    type="radio"
                    name={`preferred-${kind}`}
                    checked={preferredId === row.id}
                    disabled={!row.url.trim()}
                    onChange={() =>
                      setDraft((current) => ({
                        ...current,
                        preferredId: row.id,
                      }))
                    }
                    aria-label={`Try instance ${index + 1} first`}
                    className="size-5 shrink-0 accent-accent"
                  />
                ) : null}
                <Input
                  id={inputId}
                  value={row.url}
                  onChange={(event) =>
                    updateRow(row.id, event.currentTarget.value)
                  }
                  placeholder={`https://${kind}.example.org`}
                  aria-label={`Instance ${index + 1} address`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error || view ? messageId : undefined}
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="font-mono text-sm"
                />
                <IconButton
                  label={`Remove instance ${index + 1}`}
                  size="md"
                  shape="square"
                  onClick={() => removeRow(row.id)}
                  disabled={draft.rows.length === 1 && !row.url}
                >
                  <IconTrash />
                </IconButton>
              </div>
              {error ? (
                <p id={messageId} className="text-sm text-live">
                  {error}
                </p>
              ) : view ? (
                <p
                  id={messageId}
                  className="flex flex-wrap items-center gap-2 text-sm text-muted"
                >
                  <HealthPill label={view.label} tone={view.tone} />
                  {view.error ? (
                    <span className="line-clamp-2 font-mono text-xs break-all">
                      {view.error}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <div className="flex flex-col items-start gap-1">
        <Button variant="ghost" size="sm" onClick={addRow} disabled={!canAdd}>
          <IconPlus size={18} />
          Add instance
        </Button>
        <p className="text-sm text-muted">
          {showPreferred
            ? "owntube tries the selected one first and moves to the next when it fails."
            : "Add a second instance as a fallback when the first one fails."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
        {savedUrls.length > 0 ? (
          <Button
            variant="ghost"
            onClick={() => void persist([], undefined)}
            disabled={save.isPending}
            className="max-sm:w-full sm:mr-auto"
          >
            Use server default
          </Button>
        ) : null}
        <Button
          variant="secondary"
          onClick={() => void test()}
          disabled={testing || filledRows.length === 0}
          className="max-sm:flex-1 sm:ml-auto"
        >
          {testing ? "Testing…" : "Test"}
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={save.isPending}
          className="max-sm:flex-1"
        >
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
