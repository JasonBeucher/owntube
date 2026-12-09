# owntube TV (`apps/tv`)

Android TV / Fire TV client. A thin consumer of the OwnTube web `AppRouter` over tRPC: every
video, feed, recommendation and account call goes to your own owntube server. Built with Expo
SDK 52 + `react-native-tvos` 0.76; playback through ExoPlayer (`expo-video`).

## Features

- **Sign in** by scanning a QR code with a phone already signed in (device pairing), or with
  email and password. The server URL is editable on the sign-in screen and in Settings.
  If the server is protected by Cloudflare Access, select **Cloudflare Access** and enter a
  dedicated Service Token's Client ID and Client Secret. Authorize that token with a **Service
  Auth** policy in Cloudflare. Credentials are stored in Android SecureStore and scoped to the
  configured HTTPS origin; they are not bundled in the APK. The same form is available in
  Settings, including when a connection check fails.
- **Home**: topic chips (For you, Trending, Music, Gaming, Movies), Continue watching, Shared
  with you, New from your subscriptions, a Shorts shelf and the recommendation feed.
- **Search**: on-screen keyboard, live suggestions, recent searches, channel and video results.
  The keyboard key opens the system IME, which gives voice input on Android TV remotes.
  Suggestions wait for a typing pause, are spaced at least five seconds apart, and reuse a
  bounded cache. A temporary OwnTube process quota waits one minute and retries the search
  once; replacing the search cancels both its request and its cooldown.
- **Shorts**: vertical player, Up/Down to change clip, like/dislike/comments/subscribe/channel.
- **Subscriptions**: channel row, every channel as a grid (long-press to unsubscribe), latest uploads.
- **Library**: History, Watch later, Liked videos, Shared with you (from friends), playlists.
  Each list plays all / shuffles, and items can be removed.
- **Channel** pages with Videos, Shorts and About tabs, subscribe, play all. Placeholder
  publication dates are checked against video details before ordering Latest videos.
- **Player**: auto-hiding controls over a subtle bottom gradient, seek with storyboard preview (held arrows speed up),
  previous/next and a play queue, autoplay countdown, resume, captions (any upstream track),
  quality, playback speed, chapters, description, comments, SponsorBlock (auto-skip or a Skip
  button, per your server settings), like/dislike, Watch later, subscribe, add to playlist,
  share with a friend. When a stream fails it falls back to the next quality, then offers to
  retry, switch upstream (Piped/Invidious), skip to the next video or go back.
- **Long-press OK** on any card opens its menu (play, channel, Watch later, add to playlist,
  share, don't recommend the channel, plus list-specific removals).

## Remote and focus rules

Playback uses one ExoPlayer for both tracks, including separate HD video/audio URLs.
The isolated pnpm install applies `patches/expo-video@2.0.6.patch` to expose native
`audioUri` merging and explicit manifest MIME types. Keep that patch when upgrading
Expo: synchronizing separate JS players by repeatedly seeking the audio causes dropouts.
HLS and DASH are preferred when available. Commands hide after three seconds; secondary
video actions live in **More**.

Shelves paginate when remote focus reaches the last row rather than during layout.
Images decode at card size, and independent API calls do not wait for slow feed generation.
Home waits until it remains visible for four seconds after the main feed loads before fetching
subscriptions, then fetches the Shorts shelf afterward, avoiding a burst when opening Search.
Unchanged rows and images reuse their render output. Typing updates the query field without
redrawing every keyboard key or the previous search results; shell badge updates preserve
screen contexts and leave unrelated screens alone.

Android TV only reports key-ups to JS (key-down events are off): a short press arrives on
release, a key held for ~300 ms as one long key-down (`longRight`, `longSelect`…) and its key-up
on release, with no repeats in between. `src/lib/remote.ts` repeats held Left/Right from JS until
that key-up (seeking keeps going and speeds up), and swallows the click that follows a long press
OK, on the card and on the menu it opened.

The app is built so the remote can never get stuck:

- Back always does something, in this order: close the open menu, let the page react (the
  player hides its controls first), close the page, move to the left rail, go Home, then ask
  before exiting. One listener in `src/Shell.tsx` owns it.
- Pages and menus trap D-pad focus (`src/ui/focus-layer.tsx`), tabs trap Up/Down only, so Left
  always reaches the rail. Each layer remembers its last focused card.
- The topmost layer is rendered first in the view tree, so when Android has to pick a default
  focus it lands on what is on screen.
- Every loading, empty and error state has a focusable action.

## Layout

```
App.tsx            boot: restore session + prefs, Login or Shell
src/Shell.tsx      tabs + rail, page stack, overlay slot, Back handling
src/navigation.tsx routes, layers, overlay and Back interceptor contexts
src/screens/       one file per screen (Home, Search, Shorts, …, Login)
src/player/        WatchScreen, ProgressBar, panels, playback/history/captions hooks
src/ui/            buttons, cards, shelves, sheets, keyboard, focus layer, toast
src/lib/           api client, session, query hooks, streams, captions, prefs, remote keys
```

## Run

```bash
# with the web app running from the repo root (pnpm dev)
cd apps/tv
npx -y pnpm@9.15.9 install --ignore-workspace --shamefully-hoist
EXPO_PUBLIC_OWNTUBE_URL=http://<your-lan-ip>:3000 \
  npx -y pnpm@9.15.9 exec expo prebuild --platform android --clean
npx -y pnpm@9.15.9 run android   # EXPO_TV=1 expo run:android
```

Use pnpm 9.15.9 explicitly. This package is outside the workspace (Expo SDK 52 brings React 18,
the web app is on React 19), and newer pnpm versions reinstall `node_modules` without
`--shamefully-hoist` before running any script, which breaks Metro's module resolution.

On the Android emulator the host is `http://10.0.2.2:3000`. If the app can't reach Metro, set
the debug server to `10.0.2.2:8081` in the React Native dev menu. An emulator restored from an
old snapshot keeps its old clock, which makes every HTTPS stream fail certificate checks; cold
boot it (`-no-snapshot-load`).

## Checks

```bash
npx -y pnpm@9.15.9 run typecheck   # tsc, resolves the web AppRouter types via @web/*
npx -y pnpm@9.15.9 run test        # node --test: streams, captions, dates, Access, remote keys, history
```

Lint runs from the repo root (`pnpm lint`, Biome).
