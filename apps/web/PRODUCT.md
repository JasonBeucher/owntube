# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Self-hosters who install owntube on their own server (open-source project) and the people they share their instance with. Usage is mixed desktop browser and mobile (installed PWA): long lean-back sessions on a big screen as well as short sessions and Shorts on the phone.

## Product Purpose

A privacy-first YouTube frontend: watch, search, subscribe, and get recommendations without Google APIs, tracking, or telemetry. Success means it replaces YouTube for daily viewing without the user missing anything except the surveillance.

## Positioning

The recommender is the user's own: a content-based model (TF-IDF + MMR diversity) computed locally over their own watch history in SQLite. No collaborative filtering, no engagement optimization. Metadata and streams come from Piped/Invidious instances the operator chooses.

## Operating Context

- Home feed: personalized pool, falling back to trending on cold start or when signed out.
- Shorts, trending by region, subscriptions (merged uploads), channels, search, watch page with player, comments, chapters.
- Library: history, local playlists, watch later/likes, dashboard stats, YouTube Takeout import.
- Friends: share videos with other accounts on the same instance.
- A separate Android TV client exists (apps/tv); this record covers the web app.

## Capabilities and Constraints

- Next.js 15 App Router, Tailwind 4, tRPC, Drizzle/SQLite; solo maintainer, stack stays small.
- All UI text in English; brand name written lowercase `owntube`.
- No external tracking, fonts loaded via next/font (self-hosted at build).
- Upstream data can be slow or partial (missing thumbnails, avatars, view counts); every surface must degrade gracefully.

## Brand Commitments

The previous visual identity (charte graphique, logo, brand color) is explicitly discarded: a full redesign is authorized. Only the lowercase name `owntube` is kept.

## Evidence on Hand

Real content is whatever upstream returns (titles, thumbnails, channel avatars). No testimonials, user counts, or benchmarks exist; none may be invented.

## Product Principles

1. The user owns the feed: show why something is there, never optimize for compulsion.
2. Content first: thumbnails and titles carry the screen, chrome stays out of the way.
3. Calm, fast, and legible on both a laptop at night and a phone in hand.
4. Degrade gracefully when upstream is slow or incomplete.
