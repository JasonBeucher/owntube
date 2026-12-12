import { router } from "@/server/trpc/init";
import { authRouter } from "@/server/trpc/routers/auth";
import { channelRouter } from "@/server/trpc/routers/channel";
import { feedRouter } from "@/server/trpc/routers/feed";
import { friendsRouter } from "@/server/trpc/routers/friends";
import { historyRouter } from "@/server/trpc/routers/history";
import { interactionsRouter } from "@/server/trpc/routers/interactions";
import { playbackRouter } from "@/server/trpc/routers/playback";
import { playlistsRouter } from "@/server/trpc/routers/playlists";
import { searchRouter } from "@/server/trpc/routers/search";
import { settingsRouter } from "@/server/trpc/routers/settings";
import { shortsRouter } from "@/server/trpc/routers/shorts";
import { sponsorblockRouter } from "@/server/trpc/routers/sponsorblock";
import { subscriptionsRouter } from "@/server/trpc/routers/subscriptions";
import { takeoutRouter } from "@/server/trpc/routers/takeout";
import { tasteRouter } from "@/server/trpc/routers/taste";
import { themesRouter } from "@/server/trpc/routers/themes";
import { trendingRouter } from "@/server/trpc/routers/trending";
import { videoRouter } from "@/server/trpc/routers/video";

export const appRouter = router({
  auth: authRouter,
  channel: channelRouter,
  feed: feedRouter,
  friends: friendsRouter,
  history: historyRouter,
  interactions: interactionsRouter,
  playback: playbackRouter,
  playlists: playlistsRouter,
  search: searchRouter,
  shorts: shortsRouter,
  settings: settingsRouter,
  sponsorblock: sponsorblockRouter,
  subscriptions: subscriptionsRouter,
  takeout: takeoutRouter,
  taste: tasteRouter,
  themes: themesRouter,
  trending: trendingRouter,
  video: videoRouter,
});

export type AppRouter = typeof appRouter;
