"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  IconLibrary,
  IconLogout,
  IconSettings,
  IconTv,
} from "@/components/ui/icons";
import {
  Menu,
  MenuItem,
  MenuLabel,
  MenuLink,
  MenuSeparator,
} from "@/components/ui/menu";
import { signOutAction } from "@/server/auth-actions";

export type ShellAccount = {
  email: string | null;
} | null;

function accountInitial(email: string | null): string {
  const first = email?.trim().charAt(0);
  return first ? first.toUpperCase() : "?";
}

export function AccountMenu({ account }: { account: ShellAccount }) {
  if (!account) {
    return (
      <Button asChild variant="primary" size="sm">
        <Link href="/login">Sign in</Link>
      </Button>
    );
  }

  return (
    <Menu
      label="Account"
      trigger={(triggerProps) => (
        <button
          type="button"
          {...triggerProps}
          aria-label="Account"
          className="grid size-11 shrink-0 place-items-center rounded-full"
        >
          <span className="grid size-9 place-items-center rounded-card bg-accent font-display text-md font-extrabold text-accent-fg">
            {accountInitial(account.email)}
          </span>
        </button>
      )}
    >
      {account.email ? <MenuLabel>{account.email}</MenuLabel> : null}
      <MenuLink href="/library" icon={<IconLibrary />}>
        My owntube
      </MenuLink>
      <MenuLink href="/settings" icon={<IconSettings />}>
        Settings
      </MenuLink>
      <MenuLink href="/tv/pair" icon={<IconTv />}>
        Pair a TV
      </MenuLink>
      <MenuSeparator />
      <MenuItem
        icon={<IconLogout />}
        onSelect={() => {
          void signOutAction();
        }}
      >
        Sign out
      </MenuItem>
    </Menu>
  );
}
