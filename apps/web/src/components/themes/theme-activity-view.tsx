"use client";

import type { inferRouterOutputs } from "@trpc/server";
import Link from "next/link";
import { useState } from "react";
import {
  describeLlmUsage,
  describeRunSummary,
  describeRunTrigger,
  describeThemeBuild,
  formatElapsed,
  RUN_KIND_LABELS,
} from "@/components/themes/theme-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconChevronLeft, IconWarning } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPublishedLabel } from "@/lib/video-display";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/react";

type Activity = inferRouterOutputs<AppRouter>["themes"]["activity"];
type Run = Activity["runs"][number];
type RunDetail =
  inferRouterOutputs<AppRouter>["themes"]["activityRun"]["details"][number];

/** While something runs, the page reads the state again this often. */
const BUSY_REFRESH_MS = 3000;
const IDLE_REFRESH_MS = 30_000;
const NUMBER_FORMAT = new Intl.NumberFormat("en-US");

function isBusy(activity: Activity | undefined): boolean {
  if (!activity) return false;
  return (
    activity.channels.state === "running" ||
    activity.channels.state === "waiting" ||
    activity.videos.state === "running" ||
    activity.videos.state === "waiting" ||
    activity.discovery.running
  );
}

function clockTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const share = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(done, total)}
      className="h-1.5 overflow-hidden rounded-full bg-raised"
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-500"
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}

/** One line on what a kind of pass does next, when it is not running. */
function nextStep(
  state: "running" | "waiting" | "paused" | "idle",
  nextCheckAt: number | null,
  waitingWork: boolean,
): string {
  if (state === "waiting") return "Waiting for the current pass to finish.";
  if (state === "paused") {
    return nextCheckAt
      ? `Your local AI didn't answer. Next try from ${clockTime(nextCheckAt)}, on a Home visit.`
      : "Your local AI didn't answer. owntube tries again on your next Home visit.";
  }
  if (!waitingWork) {
    return nextCheckAt
      ? `Up to date. Next check from ${clockTime(nextCheckAt)}, on a Home visit.`
      : "Up to date. Next check on your next Home visit.";
  }
  return nextCheckAt
    ? `Starts again from ${clockTime(nextCheckAt)}, on a Home visit.`
    : "Starts on your next Home visit.";
}

function StatusCard({
  title,
  headline,
  detail,
  progress,
}: {
  title: string;
  headline: string;
  detail: string;
  progress?: { done: number; total: number };
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-panel bg-surface p-5">
      <p className="text-sm font-semibold text-muted">{title}</p>
      <p className="text-lg font-semibold" aria-live="polite">
        {headline}
      </p>
      {progress ? <ProgressBar {...progress} /> : null}
      <p className="text-sm text-muted">{detail}</p>
    </div>
  );
}

function NowPanel({ activity }: { activity: Activity }) {
  const { channels, videos } = activity;
  const videoHeadline =
    videos.state === "running"
      ? videos.total > 0
        ? `Sorting videos: ${NUMBER_FORMAT.format(Math.min(videos.done, videos.total))} of ${NUMBER_FORMAT.format(videos.total)}`
        : "Looking for new videos…"
      : `${NUMBER_FORMAT.format(videos.sortedCount)} videos sorted`;
  const videoDetail =
    videos.state === "running"
      ? `${NUMBER_FORMAT.format(videos.sortedCount)} sorted so far, ${NUMBER_FORMAT.format(videos.waitingCount)} waiting.`
      : `${NUMBER_FORMAT.format(videos.waitingCount)} waiting. ${nextStep(videos.state, videos.nextCheckAt, videos.waitingCount > 0)}`;
  const channelHeadline =
    channels.state === "running"
      ? (describeThemeBuild({
          state: "running",
          phase: channels.phase,
          done: channels.done,
          total: channels.total,
        }) ?? "Sorting your channels…")
      : `${NUMBER_FORMAT.format(channels.classifiedCount)} of ${NUMBER_FORMAT.format(channels.subscriptionCount)} channels sorted`;
  const unsorted = channels.subscriptionCount - channels.classifiedCount;
  const channelDetail =
    channels.state === "running"
      ? "New channels are placed in a theme; your own placements stay."
      : nextStep(channels.state, channels.nextCheckAt, unsorted > 0);

  return (
    <section aria-label="Now" className="gutter grid gap-3 md:grid-cols-2">
      <StatusCard
        title={RUN_KIND_LABELS.videos}
        headline={videoHeadline}
        detail={videoDetail}
        progress={
          videos.state === "running" && videos.total > 0
            ? { done: videos.done, total: videos.total }
            : undefined
        }
      />
      <StatusCard
        title={RUN_KIND_LABELS.channels}
        headline={channelHeadline}
        detail={
          channels.lastError && channels.state !== "running"
            ? `${channelDetail} Last error: ${channels.lastError}`
            : channelDetail
        }
        progress={
          channels.state === "running" && channels.total > 1
            ? { done: channels.done, total: channels.total }
            : undefined
        }
      />
      {activity.discovery.running ? (
        <p className="text-sm text-muted md:col-span-2">
          Your local AI is also picking today's Discover searches.
        </p>
      ) : null}
    </section>
  );
}

const STATUS_LABELS: Record<Run["status"], string> = {
  running: "Running",
  done: "Done",
  paused: "No answer",
  failed: "Failed",
  interrupted: "Interrupted",
};

function RunStatus({ status }: { status: Run["status"] }) {
  return (
    <Badge
      variant={status === "running" ? "new" : "outline"}
      className={
        status === "failed" || status === "paused" || status === "interrupted"
          ? "border-live text-live"
          : undefined
      }
    >
      {STATUS_LABELS[status]}
    </Badge>
  );
}

function groupBy<T>(items: readonly T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

function DetailGroup({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-sm font-semibold">
        {title} <span className="font-normal text-muted">· {count}</span>
      </h4>
      <ul className="flex flex-col gap-1 text-sm">{children}</ul>
    </div>
  );
}

function VideoDetails({ details }: { details: RunDetail[] }) {
  const videos = details.filter(
    (detail): detail is Extract<RunDetail, { type: "video" }> =>
      detail.type === "video",
  );
  if (videos.length === 0) {
    return <p className="text-sm text-muted">No video sorted yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {groupBy(videos, (video) =>
        video.to === undefined
          ? "No answer from your local AI"
          : (video.to ?? "Other"),
      ).map(([theme, items]) => (
        <DetailGroup key={theme} title={theme} count={items.length}>
          {items.map((video, index) => (
            <li
              // A pass can meet the same title twice (re-uploads).
              key={`${video.channel}-${video.title}-${index}`}
              className="min-w-0"
            >
              <span className="text-muted">{video.channel} · </span>
              {video.title}
              {video.from !== undefined && video.from !== video.to ? (
                <span className="text-reason">
                  {" "}
                  · was {video.from ?? "Other"}
                </span>
              ) : null}
            </li>
          ))}
        </DetailGroup>
      ))}
    </div>
  );
}

function ChannelDetails({ details }: { details: RunDetail[] }) {
  const themes = details.filter(
    (detail): detail is Extract<RunDetail, { type: "theme" }> =>
      detail.type === "theme",
  );
  const channels = details.filter(
    (detail): detail is Extract<RunDetail, { type: "channel" }> =>
      detail.type === "channel",
  );
  if (themes.length === 0 && channels.length === 0) {
    return <p className="text-sm text-muted">No channel sorted yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {themes.length > 0 ? (
        <DetailGroup title="New themes" count={themes.length}>
          {themes.map((theme) => (
            <li key={theme.name}>
              <span className="font-semibold">{theme.name}</span>
              {theme.description ? (
                <span className="text-muted"> · {theme.description}</span>
              ) : null}
            </li>
          ))}
        </DetailGroup>
      ) : null}
      {groupBy(channels, (channel) => channel.theme ?? "Other").map(
        ([theme, items]) => (
          <DetailGroup key={theme} title={theme} count={items.length}>
            {items.map((channel) => (
              <li key={`${channel.phase}-${channel.channel}`}>
                {channel.channel}
                <span className="text-muted">
                  {channel.secondary ? ` · also ${channel.secondary}` : ""}
                  {channel.confidence !== null
                    ? ` · ${Math.round(channel.confidence * 100)}% sure`
                    : ""}
                  {channel.phase === "reclassify" ? " · sorted again" : ""}
                </span>
              </li>
            ))}
          </DetailGroup>
        ),
      )}
    </div>
  );
}

function SearchDetails({ details }: { details: RunDetail[] }) {
  const searches = details.filter(
    (detail): detail is Extract<RunDetail, { type: "search" }> =>
      detail.type === "search",
  );
  if (searches.length === 0) {
    return <p className="text-sm text-muted">No search kept.</p>;
  }
  return (
    <DetailGroup title="Searches" count={searches.length}>
      {searches.map((search) => (
        <li key={search.query}>
          {search.query}
          {search.theme ? (
            <span className="text-muted"> · near {search.theme}</span>
          ) : null}
        </li>
      ))}
    </DetailGroup>
  );
}

function RunDetails({ run }: { run: Run }) {
  const details = trpc.themes.activityRun.useQuery(
    { runId: run.id },
    { refetchInterval: run.status === "running" ? BUSY_REFRESH_MS : false },
  );
  if (details.isPending) return <Skeleton className="h-24 rounded-card" />;
  if (details.isError) {
    return <p className="text-sm text-muted">{details.error.message}</p>;
  }
  const list = details.data.details;
  if (run.kind === "videos") return <VideoDetails details={list} />;
  if (run.kind === "channels") return <ChannelDetails details={list} />;
  return <SearchDetails details={list} />;
}

function RunCard({ run }: { run: Run }) {
  const [open, setOpen] = useState(false);
  const detailsId = `run-${run.id}-details`;
  // A pass a restart interrupted has no end: its length is unknown.
  const duration =
    run.status === "running"
      ? `running for ${formatElapsed(Math.floor(Date.now() / 1000) - run.startedAt)}`
      : run.finishedAt !== null
        ? `took ${formatElapsed(run.finishedAt - run.startedAt)}`
        : null;
  const llm = describeLlmUsage(run.llm);
  return (
    <li className="flex flex-col gap-3 rounded-panel bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-md font-semibold">
              {RUN_KIND_LABELS[run.kind]}
            </h3>
            <RunStatus status={run.status} />
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {[
              formatPublishedLabel(undefined, run.startedAt),
              duration,
              describeRunTrigger(run.trigger),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Hide details" : "Show details"}
        </Button>
      </div>
      <p className="text-md">{describeRunSummary(run.kind, run.summary)}</p>
      {llm ? <p className="text-sm text-muted">Local AI: {llm}</p> : null}
      {run.error ? (
        <p className="flex items-start gap-2 text-sm text-live">
          <IconWarning size={16} className="mt-0.5 shrink-0" />
          {run.error}
        </p>
      ) : null}
      {open ? (
        <div id={detailsId} className="border-t border-line pt-4">
          <RunDetails run={run} />
        </div>
      ) : null}
    </li>
  );
}

/** What the local AI is doing now, and its last passes in detail. */
export function ThemeActivityView() {
  const activity = trpc.themes.activity.useQuery(undefined, {
    refetchInterval: (query) =>
      isBusy(query.state.data) ? BUSY_REFRESH_MS : IDLE_REFRESH_MS,
  });

  return (
    <div className="flex flex-col gap-7 pt-6 pb-10 lg:pt-9">
      <header className="gutter flex flex-col gap-1.5">
        <Link
          href="/themes"
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg"
        >
          <IconChevronLeft size={16} />
          Themes
        </Link>
        <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
          AI activity
        </h1>
        <p className="max-w-2xl text-md text-muted">
          What your local AI is doing now, and its last five passes. It works
          when you open Home or edit a theme, then keeps going while there is
          work left.
        </p>
      </header>

      {activity.isPending ? (
        <div className="gutter grid gap-3 md:grid-cols-2">
          <Skeleton className="h-32 rounded-panel" />
          <Skeleton className="h-32 rounded-panel" />
        </div>
      ) : activity.isError ? (
        <p className="gutter text-md text-muted">The activity couldn't load.</p>
      ) : !activity.data.enabled ? (
        <p className="gutter text-md text-muted">
          Themes need a local AI: set LLM_BASE_URL and LLM_MODEL on the server.
        </p>
      ) : (
        <>
          <NowPanel activity={activity.data} />
          <section aria-labelledby="runs-title" className="gutter">
            <h2 id="runs-title" className="mb-3 font-display text-h2 font-bold">
              Last passes
            </h2>
            {activity.data.runs.length === 0 ? (
              <p className="text-md text-muted">
                No pass yet. Open Home and your local AI starts sorting.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {activity.data.runs.map((run) => (
                  <RunCard key={run.id} run={run} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
