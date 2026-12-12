"use client";

import { IconCheck, IconChevronDown } from "@/components/ui/icons";
import {
  Menu,
  MenuItem,
  MenuLabel,
  MenuLink,
  MenuSeparator,
} from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/react";

/**
 * The theme of a followed channel, changeable from its page. Hidden when the
 * channel is not followed or the server has no local AI and no theme yet.
 */
export function ChannelThemeMenu({
  channelId,
  className,
}: {
  channelId: string;
  className?: string;
}) {
  const utils = trpc.useUtils();
  const subscription = trpc.subscriptions.status.useQuery(
    { channelId },
    { staleTime: 60_000 },
  );
  const subscribed = subscription.data?.subscribed === true;
  const current = trpc.themes.channelTheme.useQuery(
    { channelId },
    { enabled: subscribed },
  );
  const setTheme = trpc.themes.setChannelTheme.useMutation({
    onSuccess: () => void utils.themes.invalidate(),
    onError: (error) => toast(error.message),
  });

  if (!subscribed || !current.data) return null;
  const { themes, themeId, secondaryThemeId } = current.data;
  if (!current.data.enabled && themes.length === 0) return null;
  const currentName =
    themes.find((theme) => theme.id === themeId)?.name ??
    (current.data.source === null ? "Not sorted" : "Other");

  function place(nextThemeId: number | null) {
    setTheme.mutate({
      channelId,
      themeId: nextThemeId,
      secondaryThemeId:
        secondaryThemeId !== nextThemeId ? secondaryThemeId : null,
    });
  }

  return (
    <Menu
      label="Channel theme"
      align="start"
      className="max-h-[min(32rem,80dvh)] overflow-y-auto"
      trigger={(triggerProps) => (
        <button
          {...triggerProps}
          type="button"
          disabled={setTheme.isPending}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-raised px-4 text-sm font-semibold text-fg transition-colors hover:bg-raised-hover disabled:opacity-50",
            className,
          )}
        >
          Theme: {currentName}
          <IconChevronDown size={16} className="text-muted" />
        </button>
      )}
    >
      <MenuLabel>Theme</MenuLabel>
      {themes.map((theme) => (
        <MenuItem
          key={theme.id}
          icon={
            <IconCheck
              className={theme.id === themeId ? undefined : "invisible"}
            />
          }
          onSelect={() => place(theme.id)}
        >
          {theme.name}
        </MenuItem>
      ))}
      <MenuItem
        icon={
          <IconCheck
            className={
              themeId === null && current.data.source !== null
                ? undefined
                : "invisible"
            }
          />
        }
        onSelect={() => place(null)}
      >
        Other
      </MenuItem>
      <MenuSeparator />
      <MenuLink href="/themes">Manage themes</MenuLink>
    </Menu>
  );
}
