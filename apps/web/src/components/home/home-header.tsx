"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { HomeHero } from "@/components/home/home-hero";
import {
  getTopic,
  type HomeTopic,
  TOPICS,
} from "@/components/home/home-topics";
import { ChannelAvatar } from "@/components/home/home-video";
import {
  AccountMenu,
  type ShellAccount,
} from "@/components/shell/account-menu";
import {
  IconClock,
  IconHomeFilled,
  IconLibrary,
  IconSettings,
  IconShorts,
  IconSubscriptions,
  IconUser,
} from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { trpc } from "@/trpc/react";
import styles from "./home.module.css";

function Brand() {
  return (
    <Link href="/" aria-label="owntube home" className={styles.brand}>
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <path
          d="M3 11c0-7 6-10 12-7l19 11c4 2 4 8 0 10L15 36c-6 3-12 0-12-7z"
          fill="#bba9ff"
        />
        <path
          d="M3 12c0-5 5-7 9-5l20 12c2 1 4 3 2 6L15 36c-6 3-12 0-12-7z"
          fill="#9071f8"
        />
        <path
          d="M3 26c0-3 2-5 4-6l12-7 13 6c2 1 4 3 2 6L15 36c-6 3-12 0-12-7z"
          fill="#7954de"
        />
        <path
          d="M14 13a1.5 1.5 0 0 1 2.25-1.3l12 7a1.5 1.5 0 0 1 0 2.6l-12 7A1.5 1.5 0 0 1 14 27Z"
          fill="white"
        />
      </svg>
      <span>owntube</span>
    </Link>
  );
}

function Account({ account }: { account: ShellAccount }) {
  if (!account)
    return (
      <Link className={styles.login} aria-label="Sign in" href="/login">
        <IconUser size={19} />
        <span>Sign in</span>
      </Link>
    );
  return <AccountMenu account={account} />;
}

function TopicLinks({
  topic,
  close,
}: {
  topic?: HomeTopic;
  close?: () => void;
}) {
  return (
    <>
      {TOPICS.map((entry) => (
        <Link
          key={entry.id}
          className={styles.navItem}
          aria-label={entry.label}
          title={entry.label}
          href={`/?topic=${entry.id}`}
          aria-current={topic === entry ? "page" : undefined}
          onNavigate={close}
        >
          <svg
            width="21"
            height="21"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={entry.path} />
          </svg>
          <span>{entry.label}</span>
        </Link>
      ))}
    </>
  );
}

function FollowedChannels() {
  const channels = trpc.subscriptions.listSidebar.useQuery({ limit: 30 });
  if (!channels.data?.length) return null;
  return (
    <div className={styles.group}>
      <h2>Your channels</h2>
      {channels.data.map((channel) => (
        <Link
          key={channel.channelId}
          className={styles.navItem}
          href={`/channel/${encodeURIComponent(channel.channelId)}`}
          aria-label={channel.channelName}
          title={channel.channelName}
        >
          <ChannelAvatar
            name={channel.channelName}
            avatar={channel.avatarUrl}
          />
          <span>{channel.channelName}</span>
        </Link>
      ))}
    </div>
  );
}

function MobileNav({
  topic,
  account,
}: {
  topic?: HomeTopic;
  account: ShellAccount;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={styles.mobileHeader}>
        <Brand />
        <Account account={account} />
      </div>
      <nav className={styles.mobileNav} aria-label="Main">
        <Link href="/" aria-current={!topic ? "page" : undefined}>
          <IconHomeFilled size={22} />
          Home
        </Link>
        <button
          type="button"
          aria-pressed={!!topic}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <svg
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.5" />
            <path d="m8 16 2-6 6-2-2 6z" strokeLinejoin="round" />
          </svg>
          Explore
        </button>
        <Link href="/shorts">
          <IconShorts size={22} />
          Shorts
        </Link>
        {account ? (
          <Link href="/subscriptions">
            <IconSubscriptions size={22} />
            Subs
          </Link>
        ) : null}
        <Link href="/library">
          <IconLibrary size={22} />
          Library
        </Link>
      </nav>
      <Sheet title="Explore" open={open} onClose={() => setOpen(false)}>
        <nav className={styles.topics} aria-label="Topics">
          <TopicLinks topic={topic} close={() => setOpen(false)} />
        </nav>
      </Sheet>
    </>
  );
}

export function HomeHeader({ account }: { account: ShellAccount }) {
  const topic = getTopic(useSearchParams().get("topic"));
  return (
    <>
      <aside className={styles.sidebar}>
        <Brand />
        <nav className={styles.navigation} aria-label="Main">
          <Link
            aria-label="Home"
            title="Home"
            className={styles.navItem}
            href="/"
            aria-current={!topic ? "page" : undefined}
          >
            <IconHomeFilled size={22} />
            <span>Home</span>
          </Link>
          <Link
            aria-label="Shorts"
            title="Shorts"
            className={styles.navItem}
            href="/shorts"
          >
            <IconShorts size={22} />
            <span>Shorts</span>
          </Link>
          <Link
            aria-label="Subscriptions"
            title="Subscriptions"
            className={styles.navItem}
            href="/subscriptions"
          >
            <IconSubscriptions size={21} />
            <span>Subscriptions</span>
          </Link>
          <Link
            aria-label="Library"
            title="Library"
            className={styles.navItem}
            href="/library"
          >
            <IconLibrary size={21} />
            <span>Library</span>
          </Link>
          {account ? (
            <Link
              aria-label="Watch later"
              title="Watch later"
              className={styles.navItem}
              href="/library/watch-later"
            >
              <IconClock size={21} />
              <span>Watch later</span>
            </Link>
          ) : null}
          <div className={styles.group}>
            <h2>Explore</h2>
            <TopicLinks topic={topic} />
          </div>
          {account ? <FollowedChannels /> : null}
        </nav>
        <div className={styles.identity}>
          <Account account={account} />
          {account ? (
            <Link
              aria-label="Settings"
              className={styles.navItem}
              href="/settings"
            >
              <IconSettings size={20} />
              <span>Settings</span>
            </Link>
          ) : null}
        </div>
      </aside>
      <MobileNav topic={topic} account={account} />
      <HomeHero />
    </>
  );
}
