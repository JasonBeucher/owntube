import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const userProfile = sqliteTable("user_profile", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  profileJson: text("profile_json").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const watchHistory = sqliteTable(
  "watch_history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id").notNull(),
    startedAt: integer("started_at").notNull(),
    /** Engagement signal: seconds actually spent watching, accumulated. Not a seek offset. */
    durationWatched: integer("duration_watched").notNull().default(0),
    /** Where playback left off, for "continue watching". Latest value wins, so rewinding moves it back. */
    positionSeconds: integer("position_seconds").notNull().default(0),
    completed: integer("completed").notNull().default(0),
    /** Total video length when the watch was recorded; 0 = unknown (pre-tracking rows, engagement signals ignore them). */
    videoDurationSeconds: integer("video_duration_seconds")
      .notNull()
      .default(0),
    isDeleted: integer("is_deleted").notNull().default(0),
    /** 1 when recorded from the Shorts feed — excluded from the long-form recommendation signal. */
    isShort: integer("is_short").notNull().default(0),
    /** Denormalized at watch time so history search/display work without upstream fetches; null on pre-migration rows. */
    videoTitle: text("video_title"),
    channelName: text("channel_name"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("watch_history_user_started_idx").on(t.userId, t.startedAt),
    index("watch_history_video_idx").on(t.videoId),
    index("watch_history_channel_idx").on(t.channelId),
  ],
);

export const interactions = sqliteTable(
  "interactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id"),
    type: text("type").notNull(),
    /** Denormalized at write time so the liked/saved lists render without an upstream fan-out. */
    videoTitle: text("video_title"),
    channelName: text("channel_name"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("interactions_user_video_idx").on(t.userId, t.videoId),
    index("interactions_video_idx").on(t.videoId),
    index("interactions_channel_idx").on(t.channelId),
  ],
);

export const subscriptions = sqliteTable(
  "subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channelId: text("channel_id").notNull(),
    subscribedAt: integer("subscribed_at").notNull(),
  },
  (t) => [
    uniqueIndex("subscriptions_user_channel_uidx").on(t.userId, t.channelId),
    index("subscriptions_channel_idx").on(t.channelId),
  ],
);

export const channelMeta = sqliteTable(
  "channel_meta",
  {
    channelId: text("channel_id").primaryKey(),
    channelName: text("channel_name").notNull(),
    avatarUrl: text("avatar_url"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("channel_meta_updated_idx").on(t.updatedAt)],
);

export const playlists = sqliteTable(
  "playlists",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("playlists_user_idx").on(t.userId)],
);

export const playlistItems = sqliteTable(
  "playlist_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    playlistId: integer("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id"),
    /** Denormalized at write time so playlist rows render without an upstream fan-out. */
    videoTitle: text("video_title"),
    channelName: text("channel_name"),
    addedAt: integer("added_at").notNull(),
  },
  (t) => [
    uniqueIndex("playlist_items_unique_video").on(t.playlistId, t.videoId),
    index("playlist_items_playlist_idx").on(t.playlistId),
  ],
);

/** Shorts the user scrolled past in the vertical feed (separate from long-form history; loaders apply a seen window so old rows recycle). */
export const shortsSeen = sqliteTable(
  "shorts_seen",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id").notNull(),
    seenAt: integer("seen_at").notNull(),
  },
  (t) => [
    uniqueIndex("shorts_seen_user_video_uidx").on(t.userId, t.videoId),
    index("shorts_seen_user_seen_idx").on(t.userId, t.seenAt),
  ],
);

/**
 * Friend edges between instance accounts. A row starts as a pending request
 * from requesterId to addresseeId; accepting flips status to "accepted".
 * At most one row exists per user pair (either direction) — enforced in the
 * friends router since SQLite cannot index min/max pairs declaratively.
 */
export const friendships = sqliteTable(
  "friendships",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    requesterId: integer("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: integer("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    createdAt: integer("created_at").notNull(),
    respondedAt: integer("responded_at"),
  },
  (t) => [
    uniqueIndex("friendships_pair_uidx").on(t.requesterId, t.addresseeId),
    index("friendships_addressee_idx").on(t.addresseeId),
  ],
);

/** Videos sent between friends; title/channel denormalized at send time so the inbox renders without upstream fetches. */
export const videoShares = sqliteTable(
  "video_shares",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    senderId: integer("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recipientId: integer("recipient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id"),
    videoTitle: text("video_title"),
    channelName: text("channel_name"),
    note: text("note"),
    createdAt: integer("created_at").notNull(),
    seenAt: integer("seen_at"),
  },
  (t) => [
    index("video_shares_recipient_idx").on(t.recipientId, t.createdAt),
    index("video_shares_sender_idx").on(t.senderId, t.createdAt),
  ],
);

/**
 * Home themes of one user, proposed by the local LLM (`source: "ai"`) or made
 * or edited by the user (`source: "user"`). A rebuild replaces only the
 * untouched AI themes.
 */
export const themes = sqliteTable(
  "themes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** Channel names given to the LLM as anchors when it classifies. */
    examplesJson: text("examples_json").notNull().default("[]"),
    source: text("source", { enum: ["ai", "user"] })
      .notNull()
      .default("ai"),
    hiddenOnHome: integer("hidden_on_home", { mode: "boolean" })
      .notNull()
      .default(false),
    /** Manual order on the home page; null follows what the user watches. */
    position: integer("position"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("themes_user_slug_uidx").on(t.userId, t.slug)],
);

/**
 * Theme of each subscribed channel for one user. A null `themeId` is the
 * "Other" group. Rows with `source: "user"` are corrections the LLM never
 * overwrites.
 */
export const channelThemes = sqliteTable(
  "channel_themes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    channelId: text("channel_id").notNull(),
    themeId: integer("theme_id").references(() => themes.id, {
      onDelete: "set null",
    }),
    secondaryThemeId: integer("secondary_theme_id").references(
      () => themes.id,
      { onDelete: "set null" },
    ),
    confidence: real("confidence"),
    source: text("source", { enum: ["ai", "user"] })
      .notNull()
      .default("ai"),
    /** What the LLM saw: a cached channel page, a fresh one, or the name only. */
    context: text("context", { enum: ["cache", "upstream", "name"] })
      .notNull()
      .default("name"),
    classifiedAt: integer("classified_at").notNull(),
  },
  (t) => [
    uniqueIndex("channel_themes_user_channel_uidx").on(t.userId, t.channelId),
    index("channel_themes_theme_idx").on(t.themeId),
  ],
);

/**
 * Theme of each video the home page may show, from the subscriptions, the
 * recommendations or the Discover searches: a channel can have videos in
 * several themes. A null `classifiedAt` is a video still waiting for the LLM;
 * a null `themeId` once classified is the "Other" group.
 */
export const videoThemes = sqliteTable(
  "video_themes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    videoId: text("video_id").notNull(),
    channelId: text("channel_id"),
    /** The video as a source last served it (`UnifiedVideo`), for the rows. */
    videoJson: text("video_json").notNull(),
    publishedAt: integer("published_at"),
    /** Last time a source served it; long-unseen videos are pruned. */
    seenAt: integer("seen_at").notNull(),
    themeId: integer("theme_id").references(() => themes.id, {
      onDelete: "set null",
    }),
    classifiedAt: integer("classified_at"),
    /** Signature of the themes the LLM saw: a change sorts the video again. */
    themesVersion: text("themes_version"),
  },
  (t) => [
    uniqueIndex("video_themes_user_video_uidx").on(t.userId, t.videoId),
    index("video_themes_user_theme_idx").on(t.userId, t.themeId),
  ],
);

/**
 * The last passes of the local LLM for a user (channel sorting, video
 * sorting, Discover searches), for the Activity page: what started them,
 * what they did and what the LLM cost. Only the most recent few are kept.
 */
export const themeRuns = sqliteTable(
  "theme_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["channels", "videos", "discovery"] }).notNull(),
    trigger: text("trigger").notNull(),
    status: text("status", {
      enum: ["running", "done", "failed", "paused"],
    }).notNull(),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
    /** Counts, as `ThemeRunSummary`. */
    summaryJson: text("summary_json").notNull().default("{}"),
    /** What the pass did, item by item, as `ThemeRunDetail[]`. */
    detailsJson: text("details_json").notNull().default("[]"),
    llmCalls: integer("llm_calls").notNull().default(0),
    llmMs: integer("llm_ms").notNull().default(0),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("theme_runs_user_started_idx").on(t.userId, t.startedAt)],
);

export const videoCache = sqliteTable(
  "video_cache",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cacheKey: text("cache_key").notNull().unique(),
    source: text("source").notNull(),
    kind: text("kind").notNull(),
    payloadJson: text("payload_json").notNull(),
    fetchedAt: integer("fetched_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => [
    index("video_cache_expires_idx").on(t.expiresAt),
    index("video_cache_kind_idx").on(t.kind),
  ],
);
