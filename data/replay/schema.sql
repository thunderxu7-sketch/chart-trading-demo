CREATE TABLE IF NOT EXISTS replay_days (
  day date PRIMARY KEY,
  scenario integer NOT NULL CHECK (scenario >= 0)
);
CREATE TABLE IF NOT EXISTS replay_runs (
  owner_hash text NOT NULL,
  day date NOT NULL REFERENCES replay_days(day),
  share_id uuid NOT NULL UNIQUE,
  actions text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (owner_hash, day),
  CHECK (cardinality(actions) <= 12),
  CHECK (actions <@ ARRAY['buy','sell','hold']::text[])
);
