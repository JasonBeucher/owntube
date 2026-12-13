"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  describeThemeBuild,
  describeThemeChannels,
  describeVideoSort,
} from "@/components/themes/theme-labels";
import {
  ConfirmSheet,
  MergeThemeSheet,
  ThemeDescriptionSheet,
  ThemeNameSheet,
} from "@/components/themes/theme-sheets";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import {
  IconChevronDown,
  IconChevronUp,
  IconMore,
  IconPlus,
  IconWarning,
} from "@/components/ui/icons";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { trpc } from "@/trpc/react";

/** While a build runs, its progress is read again this often. */
const BUILD_REFRESH_MS = 3000;
const LOADING_ROWS = ["a", "b", "c", "d", "e", "f"] as const;

type ThemeItem = {
  id: number;
  name: string;
  description: string;
  hiddenOnHome: boolean;
  position: number | null;
  channelCount: number;
  secondaryCount: number;
};

type OpenSheet =
  | { kind: "create" }
  | { kind: "rename"; theme: ThemeItem }
  | { kind: "describe"; theme: ThemeItem }
  | { kind: "merge"; theme: ThemeItem }
  | { kind: "delete"; theme: ThemeItem }
  | { kind: "rebuild" };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Every theme query reads the same tables: refresh them all after a change. */
export function useThemesRefresh() {
  const utils = trpc.useUtils();
  return useCallback(() => void utils.themes.invalidate(), [utils]);
}

function BuildPanel() {
  const refresh = useThemesRefresh();
  const status = trpc.themes.status.useQuery(undefined, {
    refetchInterval: (query) =>
      query.state.data?.state === "running" ||
      query.state.data?.videoSort.running
        ? BUILD_REFRESH_MS
        : false,
  });
  const running = status.data?.state === "running";
  const wasRunning = useRef(running);
  useEffect(() => {
    // A finished build changed the themes: reload the lists once.
    if (wasRunning.current && !running) refresh();
    wasRunning.current = running;
  }, [running, refresh]);

  if (!status.data) {
    return <Skeleton className="gutter h-24 rounded-panel" />;
  }
  if (!status.data.enabled) {
    return (
      <div className="gutter">
        <div className="flex items-start gap-3 rounded-panel bg-surface p-5">
          <IconWarning className="mt-0.5 shrink-0 text-warn" />
          <p className="text-md">
            Themes need a local AI.{" "}
            <span className="text-muted">
              Set LLM_BASE_URL and LLM_MODEL on the server (any
              OpenAI-compatible endpoint), restart owntube, and your channels
              are sorted in the background.
            </span>
          </p>
        </div>
      </div>
    );
  }
  const build =
    describeThemeBuild(status.data) ?? describeVideoSort(status.data.videoSort);
  const { classifiedCount, subscriptionCount } = status.data;
  return (
    <div className="gutter">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-panel bg-surface p-5">
        <div className="min-w-0 flex-[1_1_18rem]">
          <p className="text-md font-medium" aria-live="polite">
            {build ??
              `${classifiedCount} of ${subscriptionCount} channels sorted`}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {status.data.state === "idle" && status.data.lastError
              ? `The last build stopped: ${status.data.lastError}`
              : "Your local AI reads each channel's latest titles and description, then sorts every new video into a theme on its own. Channels you place by hand stay where you put them."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/themes/activity">Activity</Link>
          </Button>
          <RebuildButton disabled={running} onDone={refresh} />
        </div>
      </div>
    </div>
  );
}

function RebuildButton({
  disabled,
  onDone,
}: {
  disabled: boolean;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const rebuild = trpc.themes.rebuild.useMutation({
    onSuccess: () => {
      setConfirming(false);
      onDone();
    },
    onError: (error) => toast(error.message),
  });
  return (
    <>
      <Button disabled={disabled} onClick={() => setConfirming(true)}>
        Rebuild themes
      </Button>
      {confirming ? (
        <ConfirmSheet
          title="Rebuild themes?"
          description="Your local AI proposes themes again and sorts your channels from scratch. Themes you renamed, moved or hid, and channels you placed by hand, are kept."
          confirmLabel="Rebuild"
          pending={rebuild.isPending}
          onConfirm={() => rebuild.mutate()}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

function ThemeRow({
  theme,
  first,
  last,
  onOpen,
}: {
  theme: ThemeItem;
  first: boolean;
  last: boolean;
  onOpen: (sheet: OpenSheet) => void;
}) {
  const refresh = useThemesRefresh();
  const onError = (error: { message: string }) => toast(error.message);
  const setHidden = trpc.themes.setHidden.useMutation({
    onSuccess: refresh,
    onError,
  });
  const move = trpc.themes.move.useMutation({ onSuccess: refresh, onError });
  const switchId = `theme-${theme.id}-home`;

  return (
    <li className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
      <div className="min-w-0 flex-1">
        <Link
          href={`/themes/${theme.id}`}
          className="text-md font-semibold underline-offset-4 hover:underline"
        >
          {theme.name}
        </Link>
        <p className="mt-0.5 truncate text-sm text-muted">
          {describeThemeChannels(theme.channelCount, theme.secondaryCount)}
          {theme.description ? ` · ${theme.description}` : ""}
        </p>
      </div>
      <label htmlFor={switchId} className="hidden text-sm text-muted sm:block">
        On Home
      </label>
      <Switch
        id={switchId}
        aria-label={`Show ${theme.name} on Home`}
        checked={!theme.hiddenOnHome}
        disabled={setHidden.isPending}
        onCheckedChange={(checked) =>
          setHidden.mutate({ themeId: theme.id, hidden: !checked })
        }
      />
      <div className="flex">
        <IconButton
          label={`Move ${theme.name} up`}
          size="sm"
          disabled={first || move.isPending}
          onClick={() => move.mutate({ themeId: theme.id, direction: "up" })}
        >
          <IconChevronUp />
        </IconButton>
        <IconButton
          label={`Move ${theme.name} down`}
          size="sm"
          disabled={last || move.isPending}
          onClick={() => move.mutate({ themeId: theme.id, direction: "down" })}
        >
          <IconChevronDown />
        </IconButton>
      </div>
      <Menu
        label={`${theme.name} options`}
        trigger={(triggerProps) => (
          <IconButton {...triggerProps} label="More options" size="sm">
            <IconMore />
          </IconButton>
        )}
      >
        <MenuItem onSelect={() => onOpen({ kind: "rename", theme })}>
          Rename…
        </MenuItem>
        <MenuItem onSelect={() => onOpen({ kind: "describe", theme })}>
          Edit description…
        </MenuItem>
        <MenuItem onSelect={() => onOpen({ kind: "merge", theme })}>
          Merge into…
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          tone="danger"
          onSelect={() => onOpen({ kind: "delete", theme })}
        >
          Delete
        </MenuItem>
      </Menu>
    </li>
  );
}

function ThemeSheets({
  sheet,
  themes,
  onClose,
}: {
  sheet: OpenSheet | null;
  themes: readonly ThemeItem[];
  onClose: () => void;
}) {
  const refresh = useThemesRefresh();
  const done = () => {
    refresh();
    onClose();
  };
  const create = trpc.themes.create.useMutation({ onSuccess: done });
  const rename = trpc.themes.rename.useMutation({ onSuccess: done });
  const describe = trpc.themes.describe.useMutation({ onSuccess: done });
  const merge = trpc.themes.merge.useMutation({
    onSuccess: done,
    onError: (error) => toast(error.message),
  });
  const remove = trpc.themes.delete.useMutation({
    onSuccess: done,
    onError: (error) => toast(error.message),
  });

  if (!sheet || sheet.kind === "rebuild") return null;
  if (sheet.kind === "create") {
    return (
      <ThemeNameSheet
        title="New theme"
        submitLabel="Create"
        pending={create.isPending}
        error={create.error ? errorMessage(create.error) : null}
        onSubmit={(name) => create.mutate({ name })}
        onClose={onClose}
      />
    );
  }
  const { theme } = sheet;
  if (sheet.kind === "rename") {
    return (
      <ThemeNameSheet
        title={`Rename ${theme.name}`}
        initialName={theme.name}
        submitLabel="Save"
        pending={rename.isPending}
        error={rename.error ? errorMessage(rename.error) : null}
        onSubmit={(name) => rename.mutate({ themeId: theme.id, name })}
        onClose={onClose}
      />
    );
  }
  if (sheet.kind === "describe") {
    return (
      <ThemeDescriptionSheet
        themeName={theme.name}
        initialDescription={theme.description}
        pending={describe.isPending}
        error={describe.error ? errorMessage(describe.error) : null}
        onSubmit={(description) =>
          describe.mutate({ themeId: theme.id, description })
        }
        onClose={onClose}
      />
    );
  }
  if (sheet.kind === "merge") {
    return (
      <MergeThemeSheet
        themeName={theme.name}
        targets={themes.filter((item) => item.id !== theme.id)}
        pending={merge.isPending}
        onMerge={(intoId) => merge.mutate({ fromId: theme.id, intoId })}
        onClose={onClose}
      />
    );
  }
  return (
    <ConfirmSheet
      title={`Delete ${theme.name}?`}
      description="Its channels move to Other. You can place them in another theme afterwards."
      confirmLabel="Delete"
      pending={remove.isPending}
      onConfirm={() => remove.mutate({ themeId: theme.id })}
      onClose={onClose}
    />
  );
}

/** The themes of the followed channels, in Home order, with their controls. */
export function ThemesView() {
  const list = trpc.themes.list.useQuery();
  const refresh = useThemesRefresh();
  const resetOrder = trpc.themes.resetOrder.useMutation({
    onSuccess: refresh,
    onError: (error) => toast(error.message),
  });
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const themes = list.data?.themes ?? [];
  const manualOrder = themes.some((theme) => theme.position !== null);

  return (
    <div className="flex flex-col gap-7 pt-6 pb-10 lg:pt-9">
      <header className="gutter flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-display text-[2rem] leading-tight font-extrabold tracking-[-0.02em] lg:text-h1">
            Themes
          </h1>
          <p className="mt-1.5 max-w-2xl text-md text-muted">
            The channels you follow, sorted by theme. Home shows a row for each
            of the six themes you watch most, in this order.
          </p>
        </div>
        <Button onClick={() => setSheet({ kind: "create" })}>
          <IconPlus size={18} />
          New theme
        </Button>
      </header>

      <BuildPanel />

      <section aria-labelledby="themes-list-title" className="gutter">
        <div className="mb-2 flex items-center justify-between gap-4">
          <h2 id="themes-list-title" className="font-display text-h2 font-bold">
            Your themes
          </h2>
          {manualOrder ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={resetOrder.isPending}
              onClick={() => resetOrder.mutate()}
            >
              Order by what I watch
            </Button>
          ) : null}
        </div>
        {list.isPending ? (
          <ul className="flex flex-col gap-3">
            {LOADING_ROWS.map((key) => (
              <li key={key}>
                <Skeleton className="h-14" />
              </li>
            ))}
          </ul>
        ) : list.isError ? (
          <p className="text-md text-muted">Your themes couldn't load.</p>
        ) : themes.length === 0 ? (
          <p className="text-md text-muted">
            No themes yet. They appear here once your local AI has sorted your
            channels.
          </p>
        ) : (
          <ul className="rounded-panel bg-surface px-5">
            {themes.map((theme, index) => (
              <ThemeRow
                key={theme.id}
                theme={theme}
                first={index === 0}
                last={index === themes.length - 1}
                onOpen={setSheet}
              />
            ))}
          </ul>
        )}
        {list.data && list.data.otherCount + list.data.unclassifiedCount > 0 ? (
          <Link
            href="/themes/other"
            className="mt-3 flex items-center justify-between gap-4 rounded-panel bg-surface px-5 py-4 transition-colors hover:bg-raised"
          >
            <span>
              <span className="block text-md font-semibold">Other</span>
              <span className="block text-sm text-muted">
                Channels without a theme
              </span>
            </span>
            <span className="flex gap-2">
              {list.data.otherCount > 0 ? (
                <Badge>{list.data.otherCount}</Badge>
              ) : null}
              {list.data.unclassifiedCount > 0 ? (
                <Badge>{list.data.unclassifiedCount} not sorted yet</Badge>
              ) : null}
            </span>
          </Link>
        ) : null}
      </section>

      <ThemeSheets
        sheet={sheet}
        themes={themes}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}
