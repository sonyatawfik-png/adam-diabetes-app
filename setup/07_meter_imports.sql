-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — METER IMPORTS (script 7)
--  Adds import provenance to readings and the import-history table.
--  Same copy-paste routine as script 1.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0009 — METER IMPORTS: reading provenance + import history
-- glucose_readings already had a source enum; these columns record WHICH
-- device/file, and the batches table is the audit trail of every import.
-- ============================================================================
alter table glucose_readings add column if not exists source_label text
  check (char_length(source_label) <= 120);
alter table glucose_readings add column if not exists import_batch_id text
  check (char_length(import_batch_id) <= 64);

create table if not exists glucose_import_batches (
  id                 text primary key,           -- client-generated batch id
  user_id            uuid not null references patients(id) on delete cascade,
  imported_at        timestamptz not null default now(),
  kind               text not null check (kind in ('manual','bluetooth','csv','photo')),
  label              text,
  found              integer not null default 0,
  saved              integer not null default 0,
  skipped_duplicates integer not null default 0
);
create index if not exists gib_user_idx on glucose_import_batches (user_id, imported_at desc);
alter table glucose_import_batches enable row level security;
drop policy if exists gib_owner on glucose_import_batches;
create policy gib_owner on glucose_import_batches
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert on glucose_import_batches to authenticated;
