"use client";

import { type FormEvent, type Ref, useState } from "react";
import {
  StepActions,
  StepHeader,
} from "@/components/onboarding/onboarding-step";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { IconCheck, IconPlus } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import {
  hasTopic,
  MAX_TASTE_TOPICS,
  mergeTopics,
  SUGGESTED_TASTE_TOPICS,
  splitTopics,
  toggleTopic,
  topicChoices,
} from "@/lib/taste-topics";
import { trpc } from "@/trpc/react";

export function TopicsStep({
  topics,
  ownTopics,
  onChange,
  headingRef,
  error,
  onError,
  onBack,
  onSaved,
}: {
  topics: string[];
  /** Topics the user typed, kept as chips after being unselected. */
  ownTopics: string[];
  onChange: (topics: string[], ownTopics: string[]) => void;
  headingRef: Ref<HTMLHeadingElement>;
  error: string | null;
  onError: (message: string | null) => void;
  onBack: () => void;
  onSaved: (topics: string[]) => void;
}) {
  const utils = trpc.useUtils();
  const save = trpc.taste.saveKeywords.useMutation();
  const [draft, setDraft] = useState("");
  const choices = topicChoices(SUGGESTED_TASTE_TOPICS, ownTopics);
  const full = topics.length >= MAX_TASTE_TOPICS;

  const addDraft = () => {
    const typed = splitTopics(draft);
    if (typed.length === 0) return;
    onChange(mergeTopics(topics, typed), mergeTopics(ownTopics, typed));
    setDraft("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    onError(null);
    // Text left in the box counts, as if Add had been pressed.
    const merged = mergeTopics(topics, splitTopics(draft));
    try {
      await save.mutateAsync({ keywords: merged });
      await utils.taste.deck.reset();
      setDraft("");
      onSaved(merged);
    } catch {
      onError("Could not save your topics. Try again.");
    }
  };

  return (
    <form noValidate className="flex flex-col gap-8" onSubmit={handleSubmit}>
      <StepHeader
        headingRef={headingRef}
        title="What do you like to watch?"
        description="Topics shape Home until your watch history takes over. Pick a few: specific ones work best."
      />

      <section aria-labelledby="topics-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="topics-heading" className="text-sm font-semibold text-fg-2">
            Topics
          </h2>
          <p className="text-sm text-muted" aria-live="polite">
            {full
              ? `${MAX_TASTE_TOPICS} picked, the most Home can use`
              : topics.length > 0
                ? `${topics.length} picked`
                : "None picked yet"}
          </p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {choices.map((topic) => {
            const selected = hasTopic(topics, topic);
            return (
              <li key={topic}>
                <Chip
                  selected={selected}
                  disabled={!selected && full}
                  className="disabled:opacity-40"
                  onClick={() =>
                    onChange(toggleTopic(topics, topic), ownTopics)
                  }
                >
                  {selected ? <IconCheck size={16} /> : <IconPlus size={16} />}
                  {topic}
                </Chip>
              </li>
            );
          })}
        </ul>
      </section>

      <Field label="Add your own" hint="Separate several with commas.">
        {(control) => (
          <div className="flex gap-2">
            <Input
              {...control}
              value={draft}
              placeholder="woodworking, Formula 1, kubernetes"
              autoComplete="off"
              enterKeyHint="done"
              disabled={full}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === ",") {
                  event.preventDefault();
                  addDraft();
                }
              }}
            />
            <Button
              variant="secondary"
              onClick={addDraft}
              disabled={full || draft.trim().length === 0}
            >
              Add
            </Button>
          </div>
        )}
      </Field>

      <StepActions error={error}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          Back
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="ml-auto"
          disabled={save.isPending}
        >
          {save.isPending
            ? "Saving…"
            : topics.length === 0 && draft.trim().length === 0
              ? "Continue without topics"
              : "Continue"}
        </Button>
      </StepActions>
    </form>
  );
}
