"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getTopic, TOPICS } from "@/components/home/home-topics";
import { IconSearch, IconUser } from "@/components/ui/icons";
import { recordSearchQuery } from "@/lib/search-query-history";
import { signOutAction } from "@/server/auth-actions";
import s from "./folio.module.css";

function Dateline() {
  const [day, setDay] = useState("");
  useEffect(() => {
    const update = () =>
      setDay(
        new Intl.DateTimeFormat("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        }).format(new Date()),
      );
    update();
    const timer = window.setInterval(update, 60000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className={s.dateline}>{day}</span>;
}

export function FolioHeader({ signedIn }: { signedIn: boolean }) {
  const topic = getTopic(useSearchParams().get("topic"));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input,textarea,select,dialog"))
      )
        return;
      event.preventDefault();
      field.current?.focus();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <header>
      <div className={s.utility}>
        <div className={s.measure}>
          <Dateline />
          <nav aria-label="Personal navigation">
            <Link href="/library">Library</Link>
            <Link href="/subscriptions">Subscriptions</Link>
            {signedIn ? (
              <>
                <Link href="/settings">Settings</Link>
                <form action={signOutAction}>
                  <button type="submit">Sign out</button>
                </form>
              </>
            ) : (
              <Link href="/login">
                <IconUser size={14} />
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </div>
      <div className={s.measure}>
        <div className={s.mast}>
          <Link href="/" aria-label="owntube home" className={s.brand}>
            owntube<span aria-hidden="true">.</span>
          </Link>
          <form
            className={s.search}
            action="/search"
            aria-label="Video search"
            onSubmit={(event) => {
              const query = field.current?.value.trim();
              if (!query) {
                event.preventDefault();
                field.current?.focus();
                return;
              }
              recordSearchQuery(query);
            }}
          >
            <button type="submit" aria-label="Search">
              <IconSearch size={20} />
            </button>
            <input
              ref={field}
              name="q"
              type="search"
              maxLength={500}
              required
              placeholder="Search videos and channels"
              aria-label="Search videos and channels"
              aria-keyshortcuts="/"
            />
            <kbd>/</kbd>
          </form>
        </div>
        <nav className={s.sections} aria-label="Sections">
          <Link href="/" aria-current={!topic ? "page" : undefined}>
            Front page
          </Link>
          {TOPICS.map((entry) => (
            <Link
              key={entry.id}
              href={`/?topic=${entry.id}`}
              aria-current={entry === topic ? "page" : undefined}
            >
              {entry.label}
            </Link>
          ))}
          <Link className={s.shorts} href="/shorts">
            Shorts <span aria-hidden="true">↗</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
