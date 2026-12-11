-- Scheduled n8n runs with catch-up after a failover. Database doto_n8n, run as n8n_app.
-- Each (schedule, slot) gets one ledger row. The writer claims due slots in a transaction, so
-- one slot is claimed once per PostgreSQL history; a claim the old writer made but whose WAL
-- did not reach the new writer is invisible there and may run again, so a run must use
-- idempotency_key = key || ':' || slot_at for its side effects.
-- Claims left open on an earlier timeline (the writer was lost mid-run) become 'uncertain'.
-- Idempotent schedules retry them; others wait for review. See docs/runbooks/n8n-schedule.md.

CREATE TABLE IF NOT EXISTS doto_schedule (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  webhook_path text NOT NULL UNIQUE CHECK (webhook_path ~ '^[A-Za-z0-9_-]{24,120}$'),
  every_minutes int CHECK (every_minutes BETWEEN 1 AND 1440),
  daily_at time[] CHECK (cardinality(daily_at) BETWEEN 1 AND 48),
  catch_up interval NOT NULL DEFAULT '6 hours' CHECK (catch_up BETWEEN interval '0' AND interval '6 hours'),
  idempotent boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  checked_until timestamptz NOT NULL DEFAULT now(),
  CHECK ((every_minutes IS NULL) <> (daily_at IS NULL))
);

CREATE TABLE IF NOT EXISTS doto_schedule_slot (
  key text NOT NULL REFERENCES doto_schedule ON DELETE CASCADE,
  slot_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('claimed','succeeded','failed','released','uncertain','skipped')),
  attempt int NOT NULL DEFAULT 1 CHECK (attempt BETWEEN 1 AND 10),
  timeline int NOT NULL,
  node text NOT NULL CHECK (node ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  claimed_at timestamptz NOT NULL,
  finished_at timestamptz,
  detail text CHECK (length(detail) <= 500),
  PRIMARY KEY (key, slot_at)
);
CREATE INDEX IF NOT EXISTS doto_schedule_slot_open ON doto_schedule_slot (status)
  WHERE status IN ('claimed','released','uncertain');

-- Current WAL timeline of the writer; it increases on every promotion.
CREATE OR REPLACE FUNCTION doto_schedule_timeline() RETURNS int LANGUAGE sql VOLATILE AS $$
  SELECT ('x' || substr(pg_walfile_name(pg_current_wal_lsn()), 1, 8))::bit(32)::int
$$;

-- Slots of one schedule in (after, upto]. every_minutes counts from 00:00 Vietnam time.
CREATE OR REPLACE FUNCTION doto_schedule_slots(s doto_schedule, after timestamptz, upto timestamptz)
RETURNS SETOF timestamptz LANGUAGE sql STABLE AS $$
  SELECT g FROM (
    SELECT generate_series(
      (date_trunc('day', after AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')
        + make_interval(mins => s.every_minutes) * (floor(
          extract(epoch FROM after - (date_trunc('day', after AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'))
          / 60 / s.every_minutes) + 1),
      upto, make_interval(mins => s.every_minutes)) AS g
    WHERE s.every_minutes IS NOT NULL
    UNION ALL
    SELECT ((d::date + t) AT TIME ZONE 'Asia/Ho_Chi_Minh')
    FROM generate_series((after AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
                         (upto AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, interval '1 day') d,
         unnest(s.daily_at) t
    WHERE s.daily_at IS NOT NULL
  ) slots
  WHERE g > after AND g <= upto
$$;

CREATE OR REPLACE FUNCTION doto_schedule_claim(p_node text)
RETURNS TABLE (key text, webhook_path text, slot_at timestamptz, attempt int, late boolean)
LANGUAGE plpgsql AS $$
DECLARE
  tl int;
  at timestamptz := clock_timestamp();
  s doto_schedule;
BEGIN
  IF pg_is_in_recovery() THEN RAISE EXCEPTION 'doto_schedule_claim needs the writer'; END IF;
  PERFORM pg_advisory_xact_lock(64922);
  tl := doto_schedule_timeline();
  UPDATE doto_schedule_slot u SET status = 'uncertain',
         detail = format('claimed on %s, timeline %s; outcome unknown', u.node, u.timeline)
   WHERE u.status = 'claimed' AND (u.timeline < tl OR u.claimed_at < at - interval '30 minutes');
  FOR s IN SELECT * FROM doto_schedule d WHERE d.active ORDER BY d.key FOR UPDATE LOOP
    INSERT INTO doto_schedule_slot AS x (key, slot_at, status, timeline, node, claimed_at, finished_at, detail)
    SELECT s.key, g,
           CASE WHEN g < at - s.catch_up THEN 'skipped' ELSE 'claimed' END, tl, p_node, at,
           CASE WHEN g < at - s.catch_up THEN at END,
           CASE WHEN g < at - s.catch_up THEN 'outside the catch-up window' END
      FROM doto_schedule_slots(s, greatest(s.checked_until, at - interval '7 days'), at) g
    ON CONFLICT DO NOTHING;
    UPDATE doto_schedule d SET checked_until = at WHERE d.key = s.key;
  END LOOP;
  -- Slots known not to have run, and unknown outcomes of idempotent schedules, run again.
  UPDATE doto_schedule_slot u
     SET status = 'claimed', attempt = u.attempt + 1, timeline = tl, node = p_node,
         claimed_at = at, finished_at = NULL, detail = NULL
    FROM doto_schedule d
   WHERE d.key = u.key AND d.active AND u.slot_at >= at - d.catch_up AND u.attempt < 10
     AND (u.status = 'released' OR (u.status = 'uncertain' AND d.idempotent));
  UPDATE doto_schedule_slot u SET status = 'skipped', finished_at = at,
         detail = coalesce(u.detail || '; ', '') || 'outside the catch-up window'
    FROM doto_schedule d
   WHERE d.key = u.key AND u.status = 'released' AND u.slot_at < at - d.catch_up;
  RETURN QUERY
    SELECT u.key, d.webhook_path, u.slot_at, u.attempt, u.slot_at < at - interval '2 minutes'
      FROM doto_schedule_slot u JOIN doto_schedule d ON d.key = u.key
     WHERE u.status = 'claimed' AND u.claimed_at = at AND u.node = p_node
     ORDER BY u.slot_at, u.key;
END $$;

-- succeeded/failed: n8n answered. released: the request never reached n8n.
-- uncertain: the request was sent but no answer came back.
CREATE OR REPLACE FUNCTION doto_schedule_finish(p_key text, p_slot timestamptz, p_attempt int,
                                                p_status text, p_detail text DEFAULT NULL)
RETURNS boolean LANGUAGE sql AS $$
  WITH done AS (
    UPDATE doto_schedule_slot SET status = p_status, finished_at = clock_timestamp(),
           detail = left(p_detail, 500)
     WHERE key = p_key AND slot_at = p_slot AND attempt = p_attempt AND status = 'claimed'
       AND p_status IN ('succeeded','failed','released','uncertain')
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM done)
$$;
