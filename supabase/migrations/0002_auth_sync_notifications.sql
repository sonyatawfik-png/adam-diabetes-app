-- ============================================================================
-- 0002 — Auth bootstrap, sync support, push notifications, backup storage
-- Builds on 0001_init.sql. Idempotent where possible.
-- ============================================================================

-- ── 1. AUTH BOOTSTRAP ───────────────────────────────────────────────────────
-- Every confirmed auth user gets a patients row automatically, so RLS
-- (user_id = auth.uid()) works from the very first sync. SECURITY DEFINER
-- because the trigger fires as supabase_auth_admin, which cannot write to
-- public tables directly.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.patients (id, display_name)
  values (
    new.id,
    -- Display name preference order: explicit metadata → email local part → generic.
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      split_part(new.email, '@', 1),
      'Patient'
    )
  )
  on conflict (id) do nothing;   -- re-runs (e.g. email re-confirmation) are no-ops
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── 2. SYNC SUPPORT ─────────────────────────────────────────────────────────
-- The client pulls incrementally: "rows of mine changed since <watermark>".
-- That query is (user_id, updated_at) — index it on every synced table.
-- updated_at itself is bumped by the touch trigger from 0001 on every write,
-- including soft deletes, so tombstones flow through the same pull.
create index if not exists gr_user_updated_idx    on glucose_readings    (user_id, updated_at);
create index if not exists ins_user_updated_idx   on insulin_doses       (user_id, updated_at);
create index if not exists meals_user_updated_idx on meals               (user_id, updated_at);
create index if not exists w_user_updated_idx     on weights             (user_id, updated_at);
create index if not exists bp_user_updated_idx    on bp_readings         (user_id, updated_at);
create index if not exists wat_user_updated_idx   on water_intake        (user_id, updated_at);
create index if not exists ex_user_updated_idx    on exercise_sessions   (user_id, updated_at);
create index if not exists nh_user_updated_idx    on notification_history(user_id, updated_at);

-- Conflict policy, enforced server-side so no client can regress data:
-- an UPDATE only wins if its client_updated_at is not older than what the
-- row already carries (last-write-wins on client clocks, ties go to server).
create or replace function public.lww_guard()
returns trigger
language plpgsql
as $$
begin
  if new.client_updated_at < old.client_updated_at then
    -- Stale write from a device that synced late: keep the existing row.
    return old;
  end if;
  return new;
end;
$$;

-- Attach the guard to every synced table (BEFORE UPDATE, after RLS check).
do $$
declare t text;
begin
  foreach t in array array[
    'glucose_readings','insulin_doses','meals','weights',
    'bp_readings','water_intake','exercise_sessions','notification_history'
  ] loop
    execute format('drop trigger if exists trg_lww on %I', t);
    execute format(
      'create trigger trg_lww before update on %I
         for each row execute function public.lww_guard()', t);
  end loop;
end $$;

-- ── 3. PUSH SUBSCRIPTIONS ───────────────────────────────────────────────────
-- One row per browser/device push endpoint. The endpoint URL is unique
-- globally (it identifies the device at the push service).
create table if not exists push_subscriptions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  endpoint          text not null unique,
  p256dh            text not null,       -- client public key (encryption)
  auth              text not null,       -- client auth secret
  user_agent        text,                -- debugging aid: which device is this
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_success_at   timestamptz,         -- set by the sender on 2xx
  failed_count      int not null default 0  -- pruned after repeated failures
);

alter table push_subscriptions enable row level security;

-- Owners manage their own subscriptions; the service role (edge function)
-- bypasses RLS by design, so no extra policy is needed for sending.
drop policy if exists push_owner_all on push_subscriptions;
create policy push_owner_all on push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on push_subscriptions to authenticated;

-- ── 4. REMINDER PREFERENCES ─────────────────────────────────────────────────
-- Which daily check-ins to nudge, and when, per user, in their timezone.
create table if not exists reminder_settings (
  user_id      uuid primary key references patients(id) on delete cascade,
  timezone     text not null default 'Australia/Melbourne',
  morning_at   time,   -- null = reminder off for that slot
  lunch_at     time,
  dinner_at    time,
  bedtime_at   time,
  appt_hours_before int not null default 24 check (appt_hours_before between 1 and 168),
  updated_at   timestamptz not null default now()
);
alter table reminder_settings enable row level security;
drop policy if exists reminder_owner_all on reminder_settings;
create policy reminder_owner_all on reminder_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on reminder_settings to authenticated;

-- ── 5. BACKUP STORAGE BUCKET ────────────────────────────────────────────────
-- Nightly per-user JSON exports land here (see backup-export edge function).
-- Private bucket: only the service role writes; owners may read their folder.
insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;

-- Path convention: backups/<user_id>/<YYYY-MM-DD>.json
drop policy if exists "backup_owner_read" on storage.objects;
create policy "backup_owner_read" on storage.objects
  for select using (
    bucket_id = 'backups'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
-- No insert/update/delete policies for authenticated users: writes are
-- service-role only, which bypasses RLS. Users cannot tamper with backups.
