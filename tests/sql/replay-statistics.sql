BEGIN;
CREATE SCHEMA replay_stats_test;
SET LOCAL search_path TO replay_stats_test;
\ir ../../data/replay/schema.sql
INSERT INTO replay_testers VALUES ('test-pilot');
WITH dates AS (SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date AS day)
INSERT INTO replay_activity (owner_hash,activity_day,started,played,finished,via_friend)
SELECT owner,day-days_ago,s,p,f,v FROM dates CROSS JOIN (VALUES
 ('test-pilot',2,true,true,true,true),
 ('test-pilot',1,false,true,false,false),
 ('single-day',2,true,true,false,false),
 ('single-day',1,false,false,false,true),
 ('new-today',0,true,false,false,true)
) AS rows(owner,days_ago,s,p,f,v);
DO $$
DECLARE
  today date := (now() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM replay_daily_statistics WHERE day=today-2 AND audience='pilot'
      AND starts=1 AND finishes=1 AND friend_entries=1 AND first_starts=1 AND returned_next_day=1 AND retention_status='final')
    OR NOT EXISTS (SELECT 1 FROM replay_daily_statistics WHERE day=today-2 AND audience='public'
      AND starts=1 AND returned_next_day=0)
    OR NOT EXISTS (SELECT 1 FROM replay_daily_statistics WHERE day=today-1 AND audience='public'
      AND starts=0 AND friend_entries=1 AND players=0 AND retention_status='in_progress')
    OR NOT EXISTS (SELECT 1 FROM replay_daily_statistics WHERE day=today AND audience='public'
      AND starts=1 AND finishes=0 AND returned_next_day IS NULL AND retention_status='pending')
    OR NOT EXISTS (SELECT 1 FROM replay_daily_statistics WHERE day=today AND audience='pilot' AND starts=0)
  THEN RAISE EXCEPTION 'Replay funnel or next-day retention is incorrect'; END IF;
END $$;
ROLLBACK;
