"use client";

import { useEffect, useState } from "react";
import { SearchBox } from "@/components/search/search-box";
import styles from "./home.module.css";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
});

function greeting(hour: number) {
  if (hour < 5 || hour >= 18) return "Good evening";
  if (hour < 12) return "Good morning";
  return "Good afternoon";
}

/** Use the viewer's clock and time zone, including when a tab stays open overnight. */
export function HomeHero() {
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <header className={styles.landscape}>
      <div className={styles.welcome}>
        <p className={styles.date}>{now ? dateFormat.format(now) : "\u00a0"}</p>
        <h1 className={styles.greeting}>
          {now ? greeting(now.getHours()) : "Welcome"}
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M19 5C21.7 20 23 22.2 36 25 23 27.8 21.7 30 19 45 16.3 30 15 27.8 2 25 15 22.2 16.3 20 19 5Z" />
            <path
              d="M37 0c1.3 7 2 8 9 10-7 1.5-7.7 2.5-9 10-1.4-7.5-2-8.5-9-10 7-2 7.6-3 9-10Z"
              fill="#ffddc3"
            />
          </svg>
        </h1>
        <SearchBox className={styles.search} shortcut />
      </div>
    </header>
  );
}
