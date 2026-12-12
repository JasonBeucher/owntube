"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";

const NAME_MAX_LENGTH = 40;

/** Name field for a new theme or a rename. */
export function ThemeNameSheet({
  title,
  initialName = "",
  submitLabel,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  title: string;
  initialName?: string;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (trimmed) onSubmit(trimmed);
  }

  return (
    <Sheet open onClose={onClose} title={title}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Name">
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={NAME_MAX_LENGTH}
              autoFocus
              onChange={(event) => setName(event.currentTarget.value)}
            />
          )}
        </Field>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!trimmed || pending}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** Picks the theme that takes in every channel of another one. */
export function MergeThemeSheet({
  themeName,
  targets,
  pending,
  onMerge,
  onClose,
}: {
  themeName: string;
  targets: readonly { id: number; name: string }[];
  pending: boolean;
  onMerge: (intoId: number) => void;
  onClose: () => void;
}) {
  const [intoId, setIntoId] = useState(targets[0]?.id ?? 0);

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Merge ${themeName}`}
      description={`Its channels join the theme you pick, and ${themeName} goes away.`}
    >
      <div className="flex flex-col gap-4">
        <Field label="Merge into">
          {(control) => (
            <Select
              {...control}
              look="field"
              className="w-full"
              value={intoId}
              onChange={(event) => setIntoId(Number(event.currentTarget.value))}
            >
              {targets.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!intoId || pending}
            onClick={() => onMerge(intoId)}
          >
            Merge
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

/** Asks before an action that can't be undone. */
export function ConfirmSheet({
  title,
  description,
  confirmLabel,
  pending,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open onClose={onClose} title={title} description={description}>
      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" disabled={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}
