-- ═══════════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — SCHEDULED JOBS (script 2 of 3) — OPTIONAL
--
--  WHAT THIS DOES: makes the server send reminders while the app is CLOSED,
--  and take automatic nightly backups. The app works perfectly without it —
--  reminders still fire whenever the app is open.
--
--  ⚠ SKIP THIS AT FIRST. Come back once everything else works.
--
--  BEFORE running it, two one-time steps in Supabase:
--    A. Left sidebar → Database → Extensions → search "pg_cron" → toggle ON.
--       Then search "pg_net" → toggle ON.
--    B. In SQL Editor, run these two lines FIRST (replace the CAPITALS —
--       both values are on Settings → API):
--         select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'project_url');
--         select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'service_role_key');
--  Then paste and Run this whole file, same as script 1.
-- ═══════════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0003 — Scheduled jobs: reminder fan-out + nightly backups
-- Uses pg_cron (scheduler) + pg_net (async HTTP) to invoke edge functions.
-- Enable both in Dashboard → Database → Extensions first.
--
-- SETUP (one-time, per project):
--   1. Store secrets in Vault so no key lives in SQL:
--        select vault.create_secret('https://YOUR-PROJECT.supabase.co', 'project_url');
--        select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'service_role_key');
--   2. Run this migration.
-- ============================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Helper: invoke an edge function with the service-role bearer token.
-- Reads project URL + key from Vault at call time — rotating the key in
-- Vault is enough, no re-migration needed.
create or replace function public.invoke_edge_function(fn_name text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  url text;
  key text;
begin
  select decrypted_secret into url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into key from vault.decrypted_secrets where name = 'service_role_key';
  if url is null or key is null then
    raise warning 'invoke_edge_function(%): vault secrets missing, skipping', fn_name;
    return;
  end if;
  perform net.http_post(
    url     := url || '/functions/v1/' || fn_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || key
    ),
    body    := jsonb_build_object('invoked_at', now())
  );
end;
$$;

-- Reminders: every 15 minutes. The function itself decides which users are
-- inside a reminder window in *their* timezone — the schedule is just a tick.
select cron.schedule(
  'glucotrack-reminders',
  '*/15 * * * *',
  $$select public.invoke_edge_function('send-reminders')$$
);

-- Backups: daily at 03:10 UTC (off-peak). Point-in-time recovery remains the
-- disaster-recovery layer (Dashboard → Database → Backups); these JSON
-- exports are the user-facing "my data, readable anywhere" layer.
select cron.schedule(
  'glucotrack-backups',
  '10 3 * * *',
  $$select public.invoke_edge_function('backup-export')$$
);

-- Housekeeping: prune notification_history older than 180 days, weekly.
select cron.schedule(
  'glucotrack-prune-notifications',
  '0 4 * * 1',
  $$delete from notification_history
      where created_at < now() - interval '180 days'
        and status in ('opened','dismissed','sent','delivered')$$
);
