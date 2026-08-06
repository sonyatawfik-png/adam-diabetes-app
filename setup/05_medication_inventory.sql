-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — MEDICATION INVENTORY (script 5)
--  Adds stock/refill columns and the refill-history table. Same copy-paste
--  routine as script 1; existing data untouched.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0007 — MEDICATION INVENTORY (server parity)
-- Inventory lives device-side like the rest of the medication reference data
-- (the app computes stock from logged usage). These columns and the refill
-- history table give exports, backups, and future sync a home for the same
-- facts. Additive only.
-- ============================================================================
alter table medications add column if not exists start_qty numeric(8,1);
alter table medications add column if not exists unit_label text
  check (unit_label in ('units','tablets','doses','pens') or unit_label is null);
alter table medications add column if not exists refilled_at timestamptz;
alter table medications add column if not exists refill_threshold_days smallint
  check (refill_threshold_days between 1 and 90 or refill_threshold_days is null);
alter table medications add column if not exists expiry_date date;
alter table medications add column if not exists batch_number text;
alter table medications add column if not exists pharmacy text;
alter table medications add column if not exists cost_cents integer
  check (cost_cents between 0 and 1000000 or cost_cents is null);

create table if not exists medication_refills (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references patients(id) on delete cascade,
  medication_id  uuid not null references medications(id) on delete cascade,
  refilled_at    timestamptz not null default now(),
  qty            numeric(8,1) not null check (qty > 0),
  cost_cents     integer check (cost_cents between 0 and 1000000),
  batch_number   text,
  expiry_date    date,
  created_at     timestamptz not null default now()
);
create index if not exists mr_user_med_idx on medication_refills (user_id, medication_id, refilled_at desc);
alter table medication_refills enable row level security;
drop policy if exists mr_owner_all on medication_refills;
create policy mr_owner_all on medication_refills
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Family: refills are visible with the medications view permission.
drop policy if exists mr_share_select on medication_refills;
create policy mr_share_select on medication_refills for select
  using (has_share_permission(user_id, 'view_medications'));
grant select, insert on medication_refills to authenticated;
