"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  StepActions,
  StepHeader,
} from "@/components/onboarding/onboarding-step";
import { RateStep } from "@/components/onboarding/rate-step";
import { TopicsStep } from "@/components/onboarding/topics-step";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconSearch,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { mergeTopics } from "@/lib/taste-topics";
import { TRENDING_REGION_OPTIONS } from "@/lib/trending-regions";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

type Step = "basics" | "topics" | "rate" | "done";

const STEPS: readonly { key: Step; label: string }[] = [
  { key: "basics", label: "Basics" },
  { key: "topics", label: "Topics" },
  { key: "rate", label: "Rate" },
  { key: "done", label: "Done" },
];

export type TasteOnboardingInitial = {
  trendingRegion: string;
  pipedBaseUrl: string;
  invidiousBaseUrl: string;
  topics: string[];
};

type Basics = {
  trendingRegion: string;
  pipedBaseUrl: string;
  invidiousBaseUrl: string;
};

function Stepper({ step }: { step: Step }) {
  const activeIndex = STEPS.findIndex((s) => s.key === step);
  return (
    <ol aria-label="Setup steps" className="grid grid-cols-4 gap-2">
      {STEPS.map((s, index) => (
        <li
          key={s.key}
          aria-current={index === activeIndex ? "step" : undefined}
          className="flex flex-col gap-2"
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1 rounded-full transition-colors duration-300",
              index <= activeIndex ? "bg-accent" : "bg-raised",
            )}
          />
          <span
            className={cn(
              "text-xs font-semibold",
              index === activeIndex ? "text-fg" : "text-muted",
            )}
          >
            <span className="sr-only">{`Step ${index + 1}: `}</span>
            {s.label}
            {index < activeIndex ? (
              <span className="sr-only"> (done)</span>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

function BasicsStep({
  basics,
  onChange,
  headingRef,
  error,
  onError,
  onSaved,
}: {
  basics: Basics;
  onChange: (basics: Basics) => void;
  headingRef: Ref<HTMLHeadingElement>;
  error: string | null;
  onError: (message: string | null) => void;
  onSaved: () => void;
}) {
  const utils = trpc.useUtils();
  const update = trpc.settings.update.useMutation();
  // Open when addresses are already set; read once so clearing a field while
  // typing does not fold the section away.
  const [instancesOpen] = useState(() =>
    Boolean(basics.pipedBaseUrl || basics.invidiousBaseUrl),
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (update.isPending) return;
    onError(null);
    try {
      await update.mutateAsync({
        trendingRegion: basics.trendingRegion,
        pipedBaseUrl: basics.pipedBaseUrl.trim() || undefined,
        invidiousBaseUrl: basics.invidiousBaseUrl.trim() || undefined,
      });
      await Promise.all([
        utils.settings.get.invalidate(),
        utils.feed.home.invalidate(),
        utils.trending.list.invalidate(),
      ]);
      onSaved();
    } catch {
      onError("Could not save these settings. Try again.");
    }
  };

  return (
    <form noValidate className="flex flex-col gap-8" onSubmit={handleSubmit}>
      <StepHeader
        headingRef={headingRef}
        title="Where are you watching from?"
        description="Trending videos and fresh picks follow this region. Everything here can be changed later in Settings."
      />

      <Field label="Region" className="max-w-sm">
        {(control) => (
          <Select
            {...control}
            look="field"
            value={basics.trendingRegion}
            onChange={(event) =>
              onChange({ ...basics, trendingRegion: event.target.value })
            }
          >
            {TRENDING_REGION_OPTIONS.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <details className="group rounded-panel bg-surface" open={instancesOpen}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-panel px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          <span className="flex-1">
            Use your own Piped or Invidious instance
            <span className="block text-sm font-normal text-muted">
              Optional. Leave empty to use the ones this server is set up with.
            </span>
          </span>
          <IconChevronDown
            size={20}
            className="shrink-0 text-muted transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-5 px-5 pt-1 pb-5">
          <Field label="Piped API address">
            {(control) => (
              <Input
                {...control}
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://pipedapi.example.com"
                value={basics.pipedBaseUrl}
                onChange={(event) =>
                  onChange({ ...basics, pipedBaseUrl: event.target.value })
                }
              />
            )}
          </Field>
          <Field label="Invidious address">
            {(control) => (
              <Input
                {...control}
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://invidious.example.com"
                value={basics.invidiousBaseUrl}
                onChange={(event) =>
                  onChange({ ...basics, invidiousBaseUrl: event.target.value })
                }
              />
            )}
          </Field>
        </div>
      </details>

      <StepActions error={error}>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="ml-auto"
          disabled={update.isPending}
        >
          {update.isPending ? "Saving…" : "Continue"}
        </Button>
      </StepActions>
    </form>
  );
}

function NextStepLink({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="group flex h-full items-start gap-4 rounded-panel bg-surface p-5 transition-colors hover:bg-raised"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-card bg-raised text-fg transition-colors group-hover:bg-raised-hover">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{text}</span>
      </span>
      <IconChevronRight size={20} className="mt-2.5 shrink-0 text-muted" />
    </Link>
  );
}

/**
 * First-run setup: region and instances, topics, a few ratings. Each step
 * saves as it goes, so leaving halfway keeps what was done.
 */
export function TasteOnboarding({
  manual,
  initial,
}: {
  /** Reopened from Settings rather than right after registering. */
  manual: boolean;
  initial: TasteOnboardingInitial;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const skipSetup = trpc.taste.skip.useMutation();
  const complete = trpc.taste.complete.useMutation();
  const [step, setStep] = useState<Step>("basics");
  const [basics, setBasics] = useState<Basics>({
    trendingRegion: initial.trendingRegion,
    pipedBaseUrl: initial.pipedBaseUrl,
    invidiousBaseUrl: initial.invidiousBaseUrl,
  });
  const [topics, setTopics] = useState(() => mergeTopics(initial.topics));
  const [ownTopics, setOwnTopics] = useState(() => mergeTopics(initial.topics));
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  const completing = useRef(false);

  // Steps swap in place: focus and scroll follow to the new step's title.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step]);

  const goTo = (next: Step) => {
    setError(null);
    setStep(next);
  };

  const goHome = () => {
    void utils.settings.get.invalidate();
    void utils.feed.home.invalidate();
    router.push("/");
  };

  const finishRating = async () => {
    if (completing.current) return;
    completing.current = true;
    setError(null);
    try {
      await complete.mutateAsync();
      goTo("done");
    } catch {
      setError("Could not finish setup. Try again.");
    } finally {
      completing.current = false;
    }
  };

  const skipAll = async () => {
    setError(null);
    try {
      await skipSetup.mutateAsync();
      goHome();
    } catch {
      setError("Could not skip setup. Try again.");
    }
  };

  const firstTopic = topics[0]?.trim() || "tech";

  return (
    <div className="gutter py-8 md:py-12">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10">
        <div className="flex flex-col gap-5">
          <div className="flex min-h-9 items-center justify-between gap-4">
            <p className="text-xs font-bold tracking-[0.1em] text-muted uppercase">
              {manual ? "Tune your recommendations" : "Welcome to owntube"}
            </p>
            {step === "done" ? null : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void skipAll()}
                disabled={skipSetup.isPending}
              >
                {skipSetup.isPending ? "Skipping…" : "Skip setup"}
              </Button>
            )}
          </div>
          <Stepper step={step} />
        </div>

        {step === "basics" ? (
          <BasicsStep
            basics={basics}
            onChange={setBasics}
            headingRef={headingRef}
            error={error}
            onError={setError}
            onSaved={() => goTo("topics")}
          />
        ) : null}

        {step === "topics" ? (
          <TopicsStep
            topics={topics}
            ownTopics={ownTopics}
            onChange={(nextTopics, nextOwn) => {
              setTopics(nextTopics);
              setOwnTopics(nextOwn);
            }}
            headingRef={headingRef}
            error={error}
            onError={setError}
            onBack={() => goTo("basics")}
            onSaved={(saved) => {
              setTopics(saved);
              setOwnTopics((own) => mergeTopics(own, saved));
              goTo("rate");
            }}
          />
        ) : null}

        {step === "rate" ? (
          <RateStep
            headingRef={headingRef}
            error={error}
            onError={setError}
            onBack={() => goTo("topics")}
            onFinish={finishRating}
            finishing={complete.isPending}
          />
        ) : null}

        {step === "done" ? (
          <section className="flex flex-col gap-8">
            <StepHeader
              headingRef={headingRef}
              icon={
                <span className="mb-1 grid size-12 place-items-center rounded-panel bg-ok/15 text-ok">
                  <IconCheck size={24} />
                </span>
              }
              title={manual ? "Recommendations updated" : "You're all set"}
              description="Home is ready. Two things that sharpen it right away:"
            />
            <ul className="grid gap-3 sm:grid-cols-2">
              <li>
                <NextStepLink
                  href="/library"
                  icon={<IconClock />}
                  title="Import your YouTube history"
                  text="Bring a Google Takeout export into My owntube."
                />
              </li>
              <li>
                <NextStepLink
                  href={`/search?q=${encodeURIComponent(firstTopic)}`}
                  icon={<IconSearch />}
                  title="Find channels to follow"
                  text={`Subscriptions feed Home too. Start with “${firstTopic}”.`}
                />
              </li>
            </ul>
            <StepActions>
              <Button
                variant="primary"
                size="lg"
                className="w-full sm:ml-auto sm:w-auto"
                onClick={goHome}
              >
                Go to Home
              </Button>
            </StepActions>
          </section>
        ) : null}
      </div>
    </div>
  );
}
