\set ON_ERROR_STOP on
\pset pager off
BEGIN;
-- P14 scaled data set (inside the caller's transaction, rolled back): 20,000 extra Sunners across the units,
-- 60,000 kudos over 30 days (2% spam, 10% anonymous) with one hashtag each, 5 hearts per kudo
-- (about 300,000, every fourth heart weight 2), two notices per kudo, one opened and one unopened box per
-- Sunner; the demo Sunner 01 (An) additionally receives 3,000 kudos and 3,000 notices (worst-case lists).
\echo '##### adding the scaled data set #####'
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
  'load' || g || '@sun-asterisk.com', '', now(), '', '', '', '',
  '{"provider":"google","providers":["google"]}', '{}', now(), now()
FROM generate_series(1, 20000) g;
INSERT INTO public.users (id, email, name, unit_id, last_login_at)
SELECT a.id, a.email, 'Load ' || md5(a.email), (array(SELECT id FROM units ORDER BY code))[1 + abs(hashtext(a.email)) % (SELECT count(*) FROM units)::int], now()
FROM auth.users a WHERE a.email LIKE 'load%@sun-asterisk.com';
CREATE TEMP TABLE lu ON COMMIT DROP AS SELECT id, row_number() OVER (ORDER BY id) AS rn FROM public.users WHERE email LIKE 'load%@sun-asterisk.com';
CREATE TEMP TABLE tags ON COMMIT DROP AS SELECT id, row_number() OVER (ORDER BY name) - 1 AS rn FROM public.hashtags;

INSERT INTO public.kudos (sender_id, receiver_id, title, content, is_anonymous, status, created_at, updated_at)
SELECT s.id, r.id, 'Load ' || g, '<p>Cáº£m Æ¡n báº¡n ráº¥t nhiá»u vÃ¬ Ä‘Ã£ há»— trá»£ dá»± Ã¡n ' || g || '</p>',
  g % 10 = 0, (CASE WHEN g % 50 = 0 THEN 'spam' ELSE 'public' END)::kudo_status,
  now() - make_interval(secs => g * 43), now() - make_interval(secs => g * 43)
FROM generate_series(1, 60000) g
JOIN lu s ON s.rn = 1 + (g * 7919) % 20000
JOIN lu r ON r.rn = 1 + (g::bigint * 104729 + 13) % 20000
WHERE s.id <> r.id;
INSERT INTO public.kudos (sender_id, receiver_id, title, content, created_at, updated_at)
SELECT s.id, 'd0000000-0000-4000-8000-000000000001', 'Load to An ' || g, '<p>Cáº£m Æ¡n An</p>',
  now() - make_interval(secs => g * 600), now() - make_interval(secs => g * 600)
FROM generate_series(1, 3000) g JOIN lu s ON s.rn = 1 + (g * 31) % 20000;
CREATE TEMP TABLE lk ON COMMIT DROP AS
  SELECT id, sender_id, receiver_id, row_number() OVER (ORDER BY id) AS rn FROM public.kudos WHERE title LIKE 'Load %';
INSERT INTO public.kudo_hashtags (kudo_id, hashtag_id)
SELECT lk.id, t.id FROM lk JOIN tags t ON t.rn = lk.rn % (SELECT count(*) FROM tags);
INSERT INTO public.hearts (kudo_id, user_id, weight)
SELECT lk.id, h.id, CASE WHEN j = 1 THEN 2 ELSE 1 END
FROM lk CROSS JOIN generate_series(1, 5) j
JOIN lu h ON h.rn = 1 + (lk.rn * 37 + j * 4001) % 20000
WHERE h.id <> lk.sender_id
ON CONFLICT DO NOTHING;
INSERT INTO public.notifications (recipient_id, kind, params, kudo_id, read_at, created_at)
SELECT lk.receiver_id, kind, '{}'::jsonb, lk.id, CASE WHEN lk.rn % 3 = 0 THEN NULL ELSE now() END, now() - make_interval(secs => lk.rn)
FROM lk CROSS JOIN (VALUES ('kudo_received'), ('heart_received')) v(kind);
INSERT INTO public.secret_boxes (user_id, seq, earned_at, opened_at, icon)
SELECT lu.id, 1, now() - make_interval(days => (lu.rn % 30)::int), now() - make_interval(days => (lu.rn % 30)::int),
  (enum_range(NULL::secret_box_icon))[1 + lu.rn % 6]
FROM lu;
INSERT INTO public.secret_boxes (user_id, seq, earned_at) SELECT lu.id, 2, now() FROM lu;
ANALYZE public.users; ANALYZE public.kudos; ANALYZE public.hearts; ANALYZE public.kudo_hashtags;
ANALYZE public.notifications; ANALYZE public.secret_boxes;

-- P14 follow-ups on the scaled data set (same transaction, rolled back by the caller):
-- (1) GetViewerKudoStats as shipped vs with the per-kudo LATERAL fence that GetProfileKudoCounts
--     already uses, for the worst-case viewer (An, 3,000+ kudos received) and a typical one;
-- (2) phase-07 S-A: what kudos_public_receiver_idx buys, by dropping it inside the transaction.
SELECT (SELECT id FROM users WHERE email = 'load777@sun-asterisk.com')::text AS typical \gset
SELECT (SELECT count(*) FROM kudos WHERE receiver_id = :'typical'::uuid) AS typical_received \gset
\echo 'typical viewer receives' :typical_received 'kudos'

PREPARE stats_shipped(uuid) AS
SELECT
  (SELECT count(*) FROM kudos WHERE receiver_id = $1::uuid AND status = 'public')::int AS kudos_received,
  (SELECT count(*) FROM kudos WHERE sender_id = $1::uuid AND status = 'public')::int AS kudos_sent,
  (SELECT coalesce(sum(hs.heart_total), 0) FROM kudos k JOIN kudo_heart_state hs ON hs.kudo_id = k.id
    WHERE k.receiver_id = $1::uuid AND k.status = 'public')::bigint AS hearts_received;
PREPARE stats_fenced(uuid) AS
SELECT
  (SELECT count(*) FROM kudos WHERE receiver_id = $1::uuid AND status = 'public')::int AS kudos_received,
  (SELECT count(*) FROM kudos WHERE sender_id = $1::uuid AND status = 'public')::int AS kudos_sent,
  (SELECT coalesce(sum(hs.heart_total), 0) FROM kudos k
    CROSS JOIN LATERAL (SELECT v.heart_total FROM kudo_heart_state v WHERE v.kudo_id = k.id OFFSET 0) hs
    WHERE k.receiver_id = $1::uuid AND k.status = 'public')::bigint AS hearts_received;

\echo '=== (1a) GetViewerKudoStats shipped, An ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE stats_shipped('d0000000-0000-4000-8000-000000000001');
\echo '=== (1b) GetViewerKudoStats fenced, An ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE stats_fenced('d0000000-0000-4000-8000-000000000001');
\echo '=== (1c) GetViewerKudoStats shipped, typical viewer ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE stats_shipped(:'typical');
\echo '=== (1d) GetViewerKudoStats fenced, typical viewer ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE stats_fenced(:'typical');
\echo '=== (1e) same answer from both forms (An, typical) ==='
EXECUTE stats_shipped('d0000000-0000-4000-8000-000000000001');
EXECUTE stats_fenced('d0000000-0000-4000-8000-000000000001');
EXECUTE stats_shipped(:'typical');
EXECUTE stats_fenced(:'typical');

PREPARE profile_received_count(uuid) AS SELECT count(*) FROM kudos k WHERE k.receiver_id = $1::uuid AND k.status = 'public';
PREPARE spotlight AS SELECT u.id, u.name, count(*)::int AS kudos FROM kudos k JOIN users u ON u.id = k.receiver_id
  WHERE k.status = 'public' GROUP BY u.id, u.name ORDER BY kudos DESC, u.name, u.id LIMIT 100;
\echo '=== (2a) with kudos_public_receiver_idx: received count An / typical, spotlight ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE profile_received_count('d0000000-0000-4000-8000-000000000001');
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE profile_received_count(:'typical');
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE spotlight;
DROP INDEX kudos_public_receiver_idx;
\echo '=== (2b) without kudos_public_receiver_idx: received count An / typical, spotlight ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE profile_received_count('d0000000-0000-4000-8000-000000000001');
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE profile_received_count(:'typical');
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE spotlight;
\echo '=== (2c) without the index: GetViewerKudoStats fenced, An ==='
EXPLAIN (ANALYZE, SUMMARY ON) EXECUTE stats_fenced('d0000000-0000-4000-8000-000000000001');

ROLLBACK;
