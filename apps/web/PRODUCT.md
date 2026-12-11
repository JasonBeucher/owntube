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

- Home: horizontal rows in the manner of streaming services. A hero (first recommendation), then Continue watching, New from your channels, For you (each card states its reason), Shorts, Trending, Your channels, and a "More for you" grid. Signed out or on cold start it falls back to trending.
- Watch page: full-bleed player, actions (like, less like this, watch later, playlist, share, don't recommend the channel), chapters, related videos, comments. A mini player keeps playing across pages.
- Shorts: vertical feed with the next short preloaded.
- Subscriptions (uploads grouped by day, watched ones dimmed), channels (Videos, Shorts, About), search (videos, channels, matches from the user's history).
- My owntube: watch later, local playlists, history by day with search and removal, YouTube Takeout import.
- Settings: sources with health checks, playback, appearance (dark, light, system), region, data export/import, account.
- A separate Android TV client exists (apps/tv); this record covers the web app.

## Capabilities and Constraints

- Next.js 15 App Router, Tailwind 4, tRPC, Drizzle/SQLite; solo maintainer, stack stays small.
- The player is in-house (`src/player/`): hls.js plus the native `<video>` element, no player framework.
- All UI text in English; brand name written lowercase `owntube`.
- No external tracking, fonts loaded via next/font (self-hosted at build).
- Upstream data can be slow or partial (missing thumbnails, avatars, view counts); every surface must degrade gracefully.
- Nothing is shown without server support: a mockup element whose data the server cannot provide yet stays out of the UI until it can.

## Brand Commitments

The 2026 rebuild set the identity, a streaming-service direction: dark by default with a light variant, a single blue accent, content carrying the screen. The mark is a square of six blue bands with a stepped pixel play; the wordmark `owntube` is lowercase in Pixelify Sans, the only place that font appears. The earlier identities (terminal + pink/red, then the "pixel sky" themes) are retired.

## Evidence on Hand

Real content is whatever upstream returns (titles, thumbnails, channel avatars). No testimonials, user counts, or benchmarks exist; none may be invented.

## Product Principles

1. The user owns the feed: show why something is there, never optimize for compulsion.
2. Content first: thumbnails and titles carry the screen, chrome stays out of the way.
3. Calm, fast, and legible on both a laptop at night and a phone in hand.
4. Degrade gracefully when upstream is slow or incomplete.
