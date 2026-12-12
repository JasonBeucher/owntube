"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getTopic, TOPICS } from "@/components/home/home-topics";
import {
  AccountMenu,
  type ShellAccount,
} from "@/components/shell/account-menu";
import {
  IconChevronDown,
  IconClose,
  IconHomeFilled,
  IconLibrary,
  IconPlay,
  IconSearch,
  IconShorts,
  IconSubscriptions,
} from "@/components/ui/icons";
import { recordSearchQuery } from "@/lib/search-query-history";
import s from "./cinema.module.css";

export function CinemaHeader({ account }: { account: ShellAccount }) {
  const router = useRouter(),
    topic = getTopic(useSearchParams().get("topic"));
  const [searching, setSearching] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (searching) input.current?.focus();
    function shortcut(e: KeyboardEvent) {
      if (e.key === "Escape" && searching) {
        setSearching(false);
        requestAnimationFrame(() => trigger.current?.focus());
        return;
      }
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          e.target.closest("input,textarea,select,dialog"))
      )
        return;
      e.preventDefault();
      setSearching(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [searching]);
  function closeSearch() {
    setSearching(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <header className={s.header}>
      <Link href="/" className={s.logo} aria-label="owntube home">
        <i>
          <IconPlay size={22} />
        </i>
        owntube
      </Link>
      <div className={s.capsule}>
        <nav aria-label="Main" hidden={searching} className={s.nav}>
          <label className={s.picker} title="Browse topics">
            <IconHomeFilled size={17} />
            <span>{topic?.label ?? "Home"}</span>
            <IconChevronDown size={13} />
            <select
              aria-label="Browse topics"
              value={topic?.id ?? ""}
              onChange={(event) =>
                router.push(
                  event.target.value ? `/?topic=${event.target.value}` : "/",
                )
              }
            >
              <option value="">Home</option>
              {TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <Link href="/shorts" aria-label="Shorts">
            <IconShorts />
            <span>Shorts</span>
          </Link>
          <Link href="/subscriptions" aria-label="Subscriptions">
            <IconSubscriptions />
            <span>Subscriptions</span>
          </Link>
          <Link href="/library" aria-label="Library">
            <IconLibrary />
            <span>Library</span>
          </Link>
          <button
            ref={trigger}
            type="button"
            aria-label="Search"
            onClick={() => setSearching(true)}
          >
            <IconSearch size={19} />
          </button>
        </nav>
        {searching ? (
          <form
            aria-label="Search videos"
            className={s.search}
            onSubmit={(e) => {
              e.preventDefault();
              const q = input.current?.value.trim();
              if (q) {
                recordSearchQuery(q);
                router.push(`/search?q=${encodeURIComponent(q)}`);
              }
            }}
          >
            <button
              type="button"
              aria-label="Close search"
              onClick={closeSearch}
            >
              <IconClose size={18} />
            </button>
            <input
              ref={input}
              name="q"
              type="search"
              maxLength={500}
              required
              placeholder="Search videos and channels"
              aria-label="Search videos and channels"
            />
            <button type="submit" aria-label="Submit search">
              <IconSearch size={19} />
            </button>
          </form>
        ) : null}
      </div>
      <div className={s.profile}>
        {account ? (
          <AccountMenu account={account} />
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </div>
    </header>
  );
}
