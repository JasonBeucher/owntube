CREATE TABLE IF NOT EXISTS theme_runs (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL,
  kind text NOT NULL,
  trigger text NOT NULL,
  status text NOT NULL,
  started_at integer NOT NULL,
  finished_at integer,
  summary_json text NOT NULL DEFAULT '{}',
  details_json text NOT NULL DEFAULT '[]',
  llm_calls integer NOT NULL DEFAULT 0,
  llm_ms integer NOT NULL DEFAULT 0,
  prompt_tokens integer NOT NULL DEFAULT 0,
  completion_tokens integer NOT NULL DEFAULT 0,
  error text,
  FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS theme_runs_user_started_idx ON theme_runs (user_id, started_at);
