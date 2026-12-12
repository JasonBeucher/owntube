CREATE TABLE IF NOT EXISTS themes (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL,
  slug text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  examples_json text NOT NULL DEFAULT '[]',
  source text NOT NULL DEFAULT 'ai',
  hidden_on_home integer NOT NULL DEFAULT 0,
  position integer,
  created_at integer NOT NULL,
  updated_at integer NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS themes_user_slug_uidx ON themes (user_id, slug);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS channel_themes (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL,
  channel_id text NOT NULL,
  theme_id integer,
  secondary_theme_id integer,
  confidence real,
  source text NOT NULL DEFAULT 'ai',
  context text NOT NULL DEFAULT 'name',
  classified_at integer NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (theme_id) REFERENCES themes(id) ON UPDATE no action ON DELETE set null,
  FOREIGN KEY (secondary_theme_id) REFERENCES themes(id) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS channel_themes_user_channel_uidx ON channel_themes (user_id, channel_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS channel_themes_theme_idx ON channel_themes (theme_id);
