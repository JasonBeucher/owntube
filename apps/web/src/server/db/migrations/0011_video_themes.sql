CREATE TABLE IF NOT EXISTS video_themes (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL,
  video_id text NOT NULL,
  channel_id text,
  video_json text NOT NULL,
  published_at integer,
  seen_at integer NOT NULL,
  theme_id integer,
  classified_at integer,
  themes_version text,
  FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (theme_id) REFERENCES themes(id) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS video_themes_user_video_uidx ON video_themes (user_id, video_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS video_themes_user_theme_idx ON video_themes (user_id, theme_id);
