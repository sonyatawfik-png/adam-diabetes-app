-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — SECURITY UPDATE (script 10) — IMPORTANT
--  If you set the database up before v3.0, run this once. It switches on
--  the per-user privacy walls that the original script described but did
--  not apply. New setups using the current script 1 already include it.
--  Same copy-paste routine as script 1. No data is changed.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0012 — SECURITY HARDENING (v3.0 production audit)
--
-- FINDING: migration 0001 documented the RLS model and trigger pattern for
-- the 23 core tables (sections 28–29) as comments — the statements were
-- never emitted. Later features secured THEIR tables individually, so the
-- gap was invisible to feature testing. This migration materialises the
-- documented model, idempotently, exactly as 0001 specified it.
--
-- Effect on a live database: no data changes; access simply becomes what
-- the design always claimed it was. Safe to run on any existing deployment.
-- ============================================================================

do $$
declare
  t text;
  -- Every user-owned domain table keyed by user_id.
  user_tables text[] := array[
    'glucose_readings','doctors','hospitals','medications','medication_schedules',
    'meals','carbohydrate_items','insulin_doses','glp1_injections','weights',
    'bp_readings','exercise_sessions','water_intake','sleep_records','appointments',
    'blood_tests','eye_checks','foot_checks','hospital_visits','emergency_contacts',
    'notes','notification_history'
  ];
begin
  foreach t in array user_tables loop
    execute format('alter table %I enable row level security', t);

    execute format('drop policy if exists own_select on %I', t);
    execute format('create policy own_select on %I for select using (user_id = auth.uid())', t);
    execute format('drop policy if exists own_insert on %I', t);
    execute format('create policy own_insert on %I for insert with check (user_id = auth.uid())', t);
    execute format('drop policy if exists own_update on %I', t);
    execute format('create policy own_update on %I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    -- Soft delete is an UPDATE of deleted_at; physical DELETE stays revoked.
    execute format('revoke delete on %I from authenticated, anon', t);
    execute format('revoke all on %I from anon', t);

    -- The touch + audit pair section 29 specified. write_audit reads
    -- new.user_id, so it applies to exactly these tables.
    execute format('drop trigger if exists trg_touch on %I', t);
    execute format('create trigger trg_touch before update on %I for each row execute function set_updated_at()', t);
    execute format('drop trigger if exists trg_audit on %I', t);
    execute format('create trigger trg_audit after insert or update on %I for each row execute function write_audit()', t);
  end loop;
end $$;

-- patients: same model keyed on id (a patient row IS the user).
alter table patients enable row level security;
drop policy if exists own_select on patients;
create policy own_select on patients for select using (id = auth.uid());
drop policy if exists own_update on patients;
create policy own_update on patients for update using (id = auth.uid()) with check (id = auth.uid());
-- inserts happen only via the handle_new_user trigger (security definer).
revoke insert, delete on patients from authenticated, anon;
revoke all on patients from anon;
drop trigger if exists trg_touch on patients;
create trigger trg_touch before update on patients for each row execute function set_updated_at();
-- Family: anyone actively in the circle may read the owner's patients row
-- (display name + targets give their shared view its context).
-- CONDITIONAL: care_circle_members arrives with the family-sharing script,
-- which may run after this one (fresh installs) or never (family not used).
-- The family script also carries this policy, so whichever order the two
-- run in, the policy exists exactly when it can.
do $$
begin
  if to_regclass('public.care_circle_members') is not null then
    execute $pol$
      drop policy if exists share_select_patients on patients;
      create policy share_select_patients on patients for select using (
        exists (select 1 from care_circle_members
                where owner_id = patients.id and member_id = auth.uid() and status = 'active'))
    $pol$;
  end if;
end $$;

-- audit_logs: readable by the owner; written only by the definer trigger.
alter table audit_logs enable row level security;
drop policy if exists own_select on audit_logs;
create policy own_select on audit_logs for select using (user_id = auth.uid());
revoke insert, update, delete on audit_logs from authenticated, anon;
revoke all on audit_logs from anon;

-- lookup_* reference tables: readable by any signed-in user, written by no one.
do $$
declare t text;
begin
  foreach t in array array['lookup_insulin_brands','lookup_bp_bands','lookup_lab_ranges','lookup_site_zones'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists ref_select on %I', t);
    execute format('create policy ref_select on %I for select to authenticated using (true)', t);
    execute format('revoke insert, update, delete on %I from authenticated, anon', t);
  end loop;
end $$;

-- The share policies from 0006/0007 now actually gate (they existed but were
-- unenforced wherever RLS was off). Nothing further needed — enabling RLS
-- activates them.
