"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/ui/field";
import { fieldControlClass, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAME_MAX_LENGTH = 40;
const DESCRIPTION_MAX_LENGTH = 200;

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

/**
 * What belongs in a theme, in the user's words. The local AI reads it to sort
 * each video, so it may say what stays out too.
 */
export function ThemeDescriptionSheet({
  themeName,
  initialDescription,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  themeName: string;
  initialDescription: string;
  pending: boolean;
  error: string | null;
  onSubmit: (description: string) => void;
  onClose: () => void;
}) {
  const [description, setDescription] = useState(initialDescription);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(description.trim());
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`What goes in ${themeName}`}
      description="Your local AI reads this to sort each new video. Say what belongs here, and what doesn't."
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Description">
          {(control) => (
            <textarea
              {...control}
              value={description}
              maxLength={DESCRIPTION_MAX_LENGTH}
              rows={3}
              placeholder="Produced videos by French creators: challenges, trips, big formats. No gaming or streams."
              onChange={(event) => setDescription(event.currentTarget.value)}
              className={cn(fieldControlClass, "h-auto resize-y py-2.5")}
            />
          )}
        </Field>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending}>
            Save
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
