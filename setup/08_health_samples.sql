-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — PLATFORM HEALTH DATA (script 8)
--  Adds the table for steps, sleep, heart-rate and energy samples.
--  Same copy-paste routine as script 1.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0010 — HEALTH SAMPLES: platform-health data (steps, sleep, HR, calories)
-- One narrow table for all sample types — samples are simple (time, type,
-- value, origin) and a generic shape means new types need no migration.
-- ============================================================================
create table if not exists health_samples (
  id                text primary key,
  user_id           uuid not null references patients(id) on delete cascade,
  sampled_at        timestamptz not null,
  sample_type       text not null check (sample_type in ('steps','heart_rate','sleep','calories','walking')),
  value             numeric(10,1) not null check (value >= 0 and value <= 200000),
  origin            text check (char_length(origin) <= 120),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index if not exists hs_user_time_idx on health_samples (user_id, sample_type, sampled_at desc);
create index if not exists hs_sync_idx on health_samples (user_id, updated_at);
alter table health_samples enable row level security;
drop policy if exists hs_owner on health_samples;
create policy hs_owner on health_samples
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on health_samples to authenticated;
drop trigger if exists trg_touch on health_samples;
create trigger trg_touch before update on health_samples for each row execute function set_updated_at();
drop trigger if exists trg_lww on health_samples;
create trigger trg_lww before update on health_samples for each row execute function lww_guard();
