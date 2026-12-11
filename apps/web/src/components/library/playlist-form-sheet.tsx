"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/ui/field";
import { fieldControlClass, Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type PlaylistDraft = { name: string; description: string };

/** Same bounds as the playlists API. */
const NAME_MAX = 120;
const DESCRIPTION_MAX = 2000;

/** Names and describes a playlist: a new one, or one being renamed. */
export function PlaylistFormSheet({
  title,
  submitLabel,
  pendingLabel,
  initial,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  pendingLabel: string;
  initial?: PlaylistDraft;
  pending: boolean;
  error: string | null;
  onSubmit: (draft: PlaylistDraft) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // The sheet opens its dialog in its own effect, which runs first, so the
  // name field takes the focus once the dialog is modal.
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Give the playlist a name.");
      nameRef.current?.focus();
      return;
    }
    onSubmit({ name: trimmed, description: description.trim() });
  }

  return (
    <Sheet open onClose={onClose} title={title}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-1">
        <Field label="Name" error={nameError}>
          {(control) => (
            <Input
              {...control}
              ref={nameRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(null);
              }}
              maxLength={NAME_MAX}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Description" hint="Optional.">
          {(control) => (
            <textarea
              {...control}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              className={cn(fieldControlClass, "h-auto resize-y py-2.5")}
            />
          )}
        </Field>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          <Button
            variant="secondary"
            onClick={onClose}
            className="max-sm:flex-1"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={pending}
            className="max-sm:flex-1"
          >
            {pending ? pendingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
