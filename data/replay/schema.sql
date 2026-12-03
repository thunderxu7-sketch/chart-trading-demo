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

-- One row per anonymous browser and Beijing activity date, even for a shared past edition.
CREATE TABLE IF NOT EXISTS replay_activity (
  owner_hash text NOT NULL,
  activity_day date NOT NULL DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date),
  started boolean NOT NULL,
  played boolean NOT NULL,
  finished boolean NOT NULL,
  via_friend boolean NOT NULL,
  PRIMARY KEY (owner_hash, activity_day)
);

-- Operator assigned. A public player cannot mark another browser as a tester.
CREATE TABLE IF NOT EXISTS replay_testers (
  owner_hash text PRIMARY KEY
);

CREATE OR REPLACE VIEW replay_daily_statistics AS
WITH events AS (
  SELECT a.*, CASE WHEN t.owner_hash IS NULL THEN 'public' ELSE 'pilot' END AS audience
  FROM replay_activity a LEFT JOIN replay_testers t USING (owner_hash)
), daily AS (
  SELECT activity_day, audience,
    count(*) FILTER (WHERE started) AS starts,
    count(*) FILTER (WHERE played) AS players,
    count(*) FILTER (WHERE finished) AS finishes,
    count(*) FILTER (WHERE via_friend) AS friend_entries
  FROM events GROUP BY activity_day, audience
), first_starts AS (
  SELECT owner_hash, audience, min(activity_day) AS first_day
  FROM events WHERE started GROUP BY owner_hash, audience
), retention AS (
  SELECT f.first_day, f.audience, count(*) AS new_players,
    count(n.owner_hash) AS returned_next_day
  FROM first_starts f LEFT JOIN replay_activity n
    ON n.owner_hash = f.owner_hash AND n.activity_day = f.first_day + 1 AND n.played
  GROUP BY f.first_day, f.audience
), clock AS (
  SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date AS today
)
SELECT c.today - g.days_ago AS day, groups.audience,
  coalesce(d.starts, 0) AS starts, coalesce(d.players, 0) AS players,
  coalesce(d.finishes, 0) AS finishes, coalesce(d.friend_entries, 0) AS friend_entries,
  coalesce(r.new_players, 0) AS first_starts,
  CASE WHEN g.days_ago >= 1 THEN coalesce(r.returned_next_day, 0) END AS returned_next_day,
  CASE g.days_ago WHEN 0 THEN 'pending' WHEN 1 THEN 'in_progress' ELSE 'final' END AS retention_status
FROM clock c
CROSS JOIN LATERAL generate_series(0, coalesce(c.today - (SELECT min(activity_day) FROM events), 0)) g(days_ago)
CROSS JOIN (VALUES ('pilot'), ('public')) groups(audience)
LEFT JOIN daily d ON d.activity_day = c.today - g.days_ago AND d.audience = groups.audience
LEFT JOIN retention r ON r.first_day = c.today - g.days_ago AND r.audience = groups.audience;
