# OwnTube

Self-hosted, privacy-first YouTube frontend. No Google APIs, no tracking, no telemetry. Video metadata and streams come from **Piped** and/or **Invidious**, and a small content-based recommender runs on top of your own watch history (stored locally in SQLite).

It's a solo side-project. Code is meant to stay maintainable by one person, so the stack is intentionally small and boring: Next.js 15 + TypeScript + tRPC + Drizzle + SQLite.

## Features

- Streaming-style home: hero, Continue watching, recommendations with their reason, a row per theme of your channels, Shorts and trending rows
- Optional local AI (any OpenAI-compatible endpoint): it sorts the channels you follow into themes, one home row each, then each new video on its own (a channel's game streams and produced videos can land in different rows), mixing in a few recommended videos from channels you don't follow. It also picks a Discover row of nearby topics from channels you don't know yet. Themes can be renamed, described in your own words (the AI sorts by that description), merged, reordered and hidden, and channels moved by hand. Without it, Home shows the latest uploads from your channels
- Personal recommendation feed (TF-IDF + MMR diversification, no collaborative filtering)
- Watch page with its own player: HLS, progressive and split audio/video sources, live streams, chapters, storyboard previews, captions, SponsorBlock, end screen with autoplay
- A mini player that keeps playing across pages, muted hover previews on cards, a vertical Shorts feed
- Channel pages, subscriptions grouped by day, search with channels and your own history
- My owntube: watch later, local playlists, watch history with search, and a Google Takeout import that reads the .zip in the browser (history with titles, subscriptions, playlists, Watch later; importing again adds only what is missing)
- Auth.js (credentials + bcrypt), multi-user accounts
- Dark and light themes, per-user Piped/Invidious overrides with health checks, JSON backup export/import, OPML export of subscriptions
- PWA (manifest + service worker)
- Docker Compose with healthcheck and restart policy

## Requirements

- Node.js 22+
- [corepack](https://nodejs.org/api/corepack.html) (ships with Node) for pnpm
- A reachable Piped or Invidious instance — public or self-hosted (see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md))

This is a pnpm workspace: the web app lives in `apps/web/` and the (work-in-progress) TV client in
`apps/tv/`. Self-hosting only ever needs `apps/web/`; the Docker image never contains TV code. The
root scripts below delegate to the web app via `pnpm --filter web`.

## Quick start

```bash
cp apps/web/.env.example apps/web/.env
corepack enable && corepack prepare pnpm@9.15.9 --activate
pnpm install
pnpm run db:migrate
pnpm dev
```

Open <http://localhost:3000>. Register an account on `/register` and you're in.

## Docker

```bash
docker compose up --build
```

Set `PIPED_BASE_URL`, `INVIDIOUS_BASE_URL` and `AUTH_SECRET` in `.env` (or in the compose `environment:` block). The SQLite database is persisted in the named volume `owntube-data`.

For Unraid deployment, use `docker-compose.unraid.yml` + `.env.unraid` and follow [docs/UNRAID-DEPLOYMENT.md](docs/UNRAID-DEPLOYMENT.md).

For a fully local setup with a self-hosted Invidious, run `bash scripts/setup-invidious.sh` and follow [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

## Routes

| Route                          | What                                                   |
| ------------------------------ | ------------------------------------------------------ |
| `/`                            | Home rows (recommendations, falls back to trending)    |
| `/watch/:videoId`              | Player, actions, related videos, comments              |
| `/shorts`                      | Vertical Shorts feed (`?v=` opens a given short first) |
| `/subscriptions`               | Latest uploads from your channels, grouped by day      |
| `/themes`                      | Themes of your channels (needs a local AI)             |
| `/themes/:themeId`             | A theme's latest videos and its channels               |
| `/themes/activity`             | What the local AI is doing, and its last five passes   |
| `/channel/:channelId`          | Channel profile: Videos, Shorts, About                 |
| `/search`                      | Videos, channels and matches from your history         |
| `/library`                     | My owntube: watch later, playlists, history, Takeout   |
| `/library/watch-later`         | Full watch later list                                  |
| `/library/playlists/:id`       | One local playlist                                     |
| `/settings`                    | Sources, playback, appearance, data, account           |
| `/login`, `/register`          | Credentials auth                                       |
| `/onboarding/taste`            | First-run taste picker                                 |

## Scripts

| Script              | Description                                         |
| ------------------- | --------------------------------------------------- |
| `pnpm dev`          | Next.js dev server (Turbopack)                      |
| `pnpm build`        | Production build                                    |
| `pnpm start`        | Production server                                   |
| `pnpm lint`         | Biome check                                         |
| `pnpm format`       | Biome format (write)                                |
| `pnpm typecheck`    | `tsc --noEmit`                                      |
| `pnpm db:migrate`   | Apply SQLite migrations                             |
| `pnpm db:generate`  | Regenerate migrations from the Drizzle schema       |
| `pnpm db:studio`    | Drizzle Studio                                      |
| `pnpm test`         | Vitest unit tests                                   |
| `pnpm test:watch`   | Vitest in watch mode                                |
| `pnpm test:e2e`     | Playwright (`e2e/`); first run: `pnpm exec playwright install` |

## Environment

All variables are documented in [.env.example](.env.example). The most important ones:

- `DATABASE_PATH` — SQLite file (default `./data/owntube.db`)
- `PIPED_BASE_URL` — Piped API base, or `disabled` to skip Piped entirely
- `INVIDIOUS_BASE_URL` — Invidious API base (used as fallback, or as the only source if Piped is disabled)
- `AUTH_SECRET` — Auth.js JWT secret (**must** be set in production)
- `LOG_LEVEL` — `debug` / `info` / `warn` / `error`
- `LLM_BASE_URL`, `LLM_MODEL` — optional local AI (OpenAI-compatible `/v1` base and model id) for the home themes and the Discover row; `LLM_TIMEOUT_MS` per request (default 300000)

## Project layout

```
src/
  app/                 Next.js App Router (pages, route handlers, providers)
  components/          UI by feature (home, search, library, settings, …) + ui/ primitives
  player/              The player: core/ (pure logic), engine/ (media), react/, ui/
  lib/                 Pure utilities (proxies, parsers, formatters, helpers)
  server/
    auth.ts            Auth.js v5 setup
    db/                Drizzle schema + SQL migrations
    errors/            Typed error classes
    recommendation/    Reco engine: signals, TF-IDF, scoring, MMR, cold-start
    services/          Piped/Invidious proxy + rate limiter
    settings/          User profile / settings logic
    subscriptions/     Channel-id reconciliation helpers
    trpc/              tRPC routers, context, root
  trpc/                Client-side tRPC + React Query setup
docs/
  SELF-HOSTING.md      Self-hosted Invidious / Piped guide + backup cron
e2e/                   Playwright tests
scripts/               Setup + migration scripts
```

## Tech stack

- **Framework**: Next.js 15 (App Router only)
- **Language**: TypeScript (strict)
- **UI**: Tailwind v4, in-house primitives (`src/components/ui/`)
- **Player**: in-house engine on hls.js and the native `<video>` element
- **State**: Zustand (vanilla stores for the player)
- **API**: tRPC v11 + TanStack Query
- **DB**: SQLite via `better-sqlite3` + Drizzle ORM
- **Auth**: Auth.js v5 (Credentials + bcrypt)
- **Validation**: Zod
- **Tests**: Vitest + Playwright
- **Lint/format**: Biome
- **Package manager**: pnpm

## Contributing

PRs and issues are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening one. For security-sensitive reports, see [SECURITY.md](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE).
