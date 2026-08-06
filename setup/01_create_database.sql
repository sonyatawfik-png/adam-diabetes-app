-- ═══════════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — DATABASE SETUP (script 1 of 3)
--
--  WHAT THIS DOES: builds the entire database — every table, every security
--  rule — in one go. It is safe to run and touches nothing else.
--
--  HOW TO RUN IT (about 1 minute):
--    1. In Supabase, click "SQL Editor" in the left sidebar.
--    2. Click "New query".
--    3. Open this file on your computer, select ALL of it (Ctrl+A / Cmd+A),
--       copy, and paste it into the big text box.
--    4. Click the green "Run" button (bottom right).
--    5. You should see "Success. No rows returned." — that means it worked.
--
--  If you see red error text mentioning "already exists", you probably ran
--  it twice — that's harmless. Any other error: run it again from a fresh
--  "New query"; if it persists, delete the Supabase project and start over
--  (nothing is lost — there's no data yet).
-- ═══════════════════════════════════════════════════════════════════════════

-- ============================================================================
--  GlucoTrack Pro — PostgreSQL Schema
--  Migration 0001_init.sql  ·  Supabase (Postgres 15+)
--  ---------------------------------------------------------------------------
--  Design contract (applies to EVERY domain table):
--    • uuid primary key, client-generatable (offline-first requirement)
--    • created_at / updated_at (trigger-maintained) / client_updated_at (sync)
--    • soft delete via deleted_at (NULL = live). No physical DELETE is granted.
--    • row ownership: user_id → auth.users, enforced by Row Level Security
--    • audit trigger writes every INSERT/UPDATE to audit_logs
--    • CHECK constraints encode clinical plausibility (same rules as the
--      client zod schemas — one validation truth, enforced at three layers)
--    • canonical units: glucose mmol/L, weight kg, height cm, carbs g.
--      Display conversion happens in the client only.
--  Scalability notes appear inline where they matter (partitioning, BRIN).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. EXTENSIONS & ENUMS
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";      -- gen_random_uuid()

-- Stable clinical vocabularies → enums (cheap, indexed, type-safe).
-- Extensible vocabularies (drug names, hospitals) → tables, not enums.
create type glucose_context   as enum ('fasting','pre_meal','post_meal','bedtime','night','other');
create type reading_source    as enum ('manual','meter','cgm','lab');
create type insulin_kind      as enum ('basal','bolus','mixed');
create type dose_reason       as enum ('meal','correction','basal','other');
create type injection_site    as enum ('abdomen_ul','abdomen_ur','abdomen_ll','abdomen_lr',
                                       'thigh_l','thigh_r','buttock_l','buttock_r','arm_l','arm_r');
create type meal_type         as enum ('breakfast','lunch','dinner','snack','other');
create type med_schedule_slot as enum ('morning','noon','evening','bedtime','weekly','as_needed');
create type bp_arm            as enum ('left','right');
create type bp_position       as enum ('sitting','standing','lying');
create type test_type         as enum ('hba1c','fasting_glucose','egfr','creatinine','acr',
                                       'total_chol','ldl','hdl','triglycerides',
                                       'alt','ast','tsh','b12','vitamin_d','other');
create type screening_result  as enum ('normal','abnormal_monitor','abnormal_referred','inconclusive');
create type appointment_status as enum ('scheduled','completed','cancelled','missed');
create type hospital_reason   as enum ('dka','severe_hypo','planned_procedure','emergency_other','unrelated');
create type note_kind         as enum ('note','symptom','sick_day','doctor_question');
create type audit_action      as enum ('insert','update','soft_delete','restore');
create type notification_kind as enum ('check_in','medication','rotation','appointment',
                                       'lab_due','screening_due','inactivity','system');
create type notification_status as enum ('scheduled','sent','delivered','opened','dismissed','failed');
create type diabetes_type     as enum ('type_1','type_2','lada','mody','gestational','other');
create type unit_pref         as enum ('mmol_l','mg_dl');

-- ---------------------------------------------------------------------------
-- 1. SHARED PLUMBING: updated_at + audit triggers (defined once, used by all)
-- ---------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Audit rows are written server-side so no client can skip the trail.
create or replace function write_audit() returns trigger
language plpgsql security definer as $$
declare v_action audit_action;
begin
  if (tg_op = 'INSERT') then
    v_action := 'insert';
  elsif (tg_op = 'UPDATE') then
    if old.deleted_at is null and new.deleted_at is not null then v_action := 'soft_delete';
    elsif old.deleted_at is not null and new.deleted_at is null then v_action := 'restore';
    else v_action := 'update';
    end if;
  end if;

  insert into audit_logs(user_id, action, table_name, record_id, old_data, new_data)
  values (coalesce(new.user_id, old.user_id), v_action, tg_table_name,
          new.id,
          case when tg_op = 'UPDATE' then to_jsonb(old) end,
          to_jsonb(new));
  return new;
end $$;

-- Helper applied after each table below:
--   trigger trg_touch  before update  → set_updated_at()
--   trigger trg_audit  after insert or update → write_audit()

-- ---------------------------------------------------------------------------
-- 2. PATIENTS  (1:1 with auth.users — Supabase owns credentials, we own profile)
-- ---------------------------------------------------------------------------
create table patients (
  id                 uuid primary key references auth.users(id) on delete cascade,
  display_name       text not null check (char_length(display_name) between 1 and 120),
  date_of_birth      date check (date_of_birth > date '1900-01-01'
                                  and date_of_birth <= current_date),
  diabetes_type      diabetes_type,
  diagnosis_year     smallint check (diagnosis_year between 1950
                                     and extract(year from current_date)::smallint),
  height_cm          numeric(5,1) check (height_cm between 50 and 260),
  blood_group        text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  unit_pref          unit_pref not null default 'mmol_l',
  theme              text not null default 'dark' check (theme in ('dark','light','high_contrast')),

  -- Personal targets (canonical mmol/L). Defaults are common consensus values;
  -- UI labels them "confirm with your care team" until edited.
  target_low_mmol    numeric(4,1) not null default 3.9 check (target_low_mmol  between 2.0 and 10.0),
  target_high_mmol   numeric(4,1) not null default 10.0 check (target_high_mmol between 4.0 and 20.0),
  hypo_alert_mmol    numeric(4,1) not null default 3.9 check (hypo_alert_mmol between 2.0 and 6.0),
  hyper_alert_mmol   numeric(4,1) not null default 13.9 check (hyper_alert_mmol between 8.0 and 25.0),
  constraint target_band_valid check (target_low_mmol < target_high_mmol),

  -- Clinician-supplied dosing parameters (nullable = feature stays off).
  icr_g_per_unit     numeric(5,1) check (icr_g_per_unit between 1 and 100),
  isf_mmol_per_unit  numeric(4,1) check (isf_mmol_per_unit between 0.1 and 10),
  correction_target_mmol numeric(4,1) check (correction_target_mmol between 4.0 and 10.0),
  clinical_params_updated_at timestamptz,

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  client_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz
);
-- Scalability: this schema is multi-tenant from day one; "Adam's app" is just
-- one row here. A future carer/clinic mode adds a delegation table + policies,
-- no reshaping.

-- ---------------------------------------------------------------------------
-- 3. BLOOD GLUCOSE READINGS  (highest-volume table in the system)
-- ---------------------------------------------------------------------------
create table glucose_readings (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  taken_at          timestamptz not null,
  value_mmol        numeric(4,1) not null check (value_mmol between 1.1 and 33.3),
  context           glucose_context not null default 'other',
  source            reading_source  not null default 'manual',
  note              text check (char_length(note) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint taken_at_not_future check (taken_at <= now() + interval '5 minutes')
);
-- Hot path: "this user's live readings, newest first, in a date window".
create index gr_user_time_idx on glucose_readings (user_id, taken_at desc)
  where deleted_at is null;
create index gr_sync_idx on glucose_readings (user_id, updated_at);        -- delta pull
-- Scalability: manual logging ≈ 2k rows/user/yr — trivial. If CGM import lands
-- (288 rows/day/user), convert to declarative monthly RANGE partitions on
-- taken_at and add a BRIN index; the PK and RLS carry over unchanged.

-- ---------------------------------------------------------------------------
-- 4. DOCTORS  &  5. HOSPITALS  (referenced by appointments/visits/checks)
-- ---------------------------------------------------------------------------
create table doctors (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  full_name         text not null check (char_length(full_name) between 1 and 160),
  role              text check (role in ('endocrinologist','gp','diabetes_educator',
                                         'podiatrist','ophthalmologist','dietitian','other')),
  clinic            text,
  phone             text check (phone ~ '^[+0-9() \-]{5,25}$'),
  email             text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  is_primary        boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index doctors_user_idx on doctors (user_id) where deleted_at is null;

create table hospitals (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  name              text not null,
  address           text,
  phone             text check (phone ~ '^[+0-9() \-]{5,25}$'),
  is_preferred      boolean not null default false,   -- surfaces on Emergency screen
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index hospitals_user_idx on hospitals (user_id) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 6. MEDICATIONS  &  7. MEDICATION SCHEDULE (normalised: one med, many slots)
-- ---------------------------------------------------------------------------
create table medications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 200),
  strength          text,                              -- '500 mg', '100 IU/mL'
  form              text check (form in ('tablet','capsule','injection','pen','liquid','patch','other')),
  is_insulin        boolean not null default false,
  prescriber_id     uuid references doctors(id),
  started_on        date not null default current_date,
  ceased_on         date check (ceased_on is null or ceased_on >= started_on),
  cease_reason      text,
  qty_dispensed     integer check (qty_dispensed between 1 and 10000),  -- refill math
  dispensed_on      date,
  note              text check (char_length(note) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index meds_user_active_idx on medications (user_id)
  where deleted_at is null and ceased_on is null;

create table medication_schedules (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  medication_id     uuid not null references medications(id) on delete cascade,
  slot              med_schedule_slot not null,
  dose_amount       numeric(7,2) check (dose_amount > 0),
  dose_unit         text check (dose_unit in ('tablet','mg','ml','units','puff','other')),
  day_of_week       smallint check (day_of_week between 1 and 7),  -- weekly meds (→ Ozempic)
  time_of_day       time,                                          -- optional exact time
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint weekly_needs_dow check (slot <> 'weekly' or day_of_week is not null)
);
create index medsched_med_idx  on medication_schedules (medication_id) where deleted_at is null;
create index medsched_user_idx on medication_schedules (user_id, active) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 8. MEALS  &  9. CARBOHYDRATES (meal → line items; enables food-db later)
-- ---------------------------------------------------------------------------
create table meals (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  eaten_at          timestamptz not null,
  meal_type         meal_type not null default 'other',
  description       text check (char_length(description) <= 500),
  total_carbs_g     numeric(5,1) check (total_carbs_g between 0 and 500),  -- denormalised sum, trigger-maintained
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index meals_user_time_idx on meals (user_id, eaten_at desc) where deleted_at is null;

create table carbohydrate_items (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  meal_id           uuid not null references meals(id) on delete cascade,
  food_name         text not null check (char_length(food_name) between 1 and 200),
  quantity          numeric(7,2) check (quantity > 0),
  quantity_unit     text,                     -- 'g','slice','cup'…
  carbs_g           numeric(5,1) not null check (carbs_g between 0 and 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index carb_meal_idx on carbohydrate_items (meal_id) where deleted_at is null;
-- Scalability: a global food reference table plugs in later; carbohydrate_items
-- gains a nullable food_ref_id — zero migration pain.

-- ---------------------------------------------------------------------------
-- 10. INSULIN DOSES  (links to the meal it covered; site feeds the body map)
-- ---------------------------------------------------------------------------
create table insulin_doses (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  medication_id     uuid references medications(id),      -- which insulin product
  taken_at          timestamptz not null,
  kind              insulin_kind not null,
  units             numeric(5,1) not null check (units between 0.5 and 100),
  reason            dose_reason not null default 'other',
  meal_id           uuid references meals(id),
  site              injection_site,
  note              text check (char_length(note) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index ins_user_time_idx on insulin_doses (user_id, taken_at desc) where deleted_at is null;
create index ins_site_idx      on insulin_doses (user_id, site, taken_at desc)
  where deleted_at is null and site is not null;          -- rotation-recency query

-- ---------------------------------------------------------------------------
-- 11. OZEMPIC / GLP-1 INJECTIONS  (weekly cadence — its own tracker & rules)
-- ---------------------------------------------------------------------------
create table glp1_injections (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references patients(id) on delete cascade,
  medication_id     uuid references medications(id),      -- e.g. the Ozempic row
  injected_at       timestamptz not null,
  dose_mg           numeric(4,2) not null check (dose_mg in (0.25, 0.5, 1.0, 2.0)),
  site              injection_site,
  pen_batch         text,                                 -- traceability
  side_effect_note  text check (char_length(side_effect_note) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index glp1_user_time_idx on glp1_injections (user_id, injected_at desc)
  where deleted_at is null;
-- The dose_mg check pins to marketed semaglutide doses; if titration schemes
-- change, relax to a range — an intentional, visible decision point.

-- ---------------------------------------------------------------------------
-- 12. WEIGHT   13. BLOOD PRESSURE   14. EXERCISE   15. WATER   16. SLEEP
-- ---------------------------------------------------------------------------
create table weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  measured_at timestamptz not null,
  weight_kg numeric(5,2) not null check (weight_kg between 20 and 300),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index weights_user_time_idx on weights (user_id, measured_at desc) where deleted_at is null;

create table bp_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  measured_at timestamptz not null,
  systolic  smallint not null check (systolic  between 60 and 260),
  diastolic smallint not null check (diastolic between 30 and 160),
  pulse     smallint check (pulse between 25 and 250),
  arm bp_arm, position bp_position,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint sys_gt_dia check (systolic > diastolic)
);
create index bp_user_time_idx on bp_readings (user_id, measured_at desc) where deleted_at is null;

create table exercise_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  started_at timestamptz not null,
  activity_type text not null check (char_length(activity_type) between 1 and 100),
  duration_min smallint not null check (duration_min between 1 and 720),
  intensity text check (intensity in ('light','moderate','vigorous')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index ex_user_time_idx on exercise_sessions (user_id, started_at desc) where deleted_at is null;

create table water_intake (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  logged_at timestamptz not null,
  volume_ml smallint not null check (volume_ml between 10 and 3000),   -- per entry
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index water_user_time_idx on water_intake (user_id, logged_at desc) where deleted_at is null;

create table sleep_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  sleep_start timestamptz not null,
  sleep_end   timestamptz not null,
  quality smallint check (quality between 1 and 5),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint sleep_order check (sleep_end > sleep_start),
  constraint sleep_max_24h check (sleep_end - sleep_start <= interval '24 hours')
);
create index sleep_user_time_idx on sleep_records (user_id, sleep_start desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 17. APPOINTMENTS
-- ---------------------------------------------------------------------------
create table appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  doctor_id   uuid references doctors(id),
  hospital_id uuid references hospitals(id),
  scheduled_at timestamptz not null,
  purpose text check (char_length(purpose) <= 300),
  status appointment_status not null default 'scheduled',
  reminder_minutes integer check (reminder_minutes between 0 and 20160),  -- ≤ 2 weeks
  outcome_note text check (char_length(outcome_note) <= 4000),
  report_path text,                       -- Supabase Storage path of attached PDF
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index appt_user_time_idx   on appointments (user_id, scheduled_at) where deleted_at is null;
create index appt_upcoming_idx    on appointments (user_id, scheduled_at)
  where deleted_at is null and status = 'scheduled';

-- ---------------------------------------------------------------------------
-- 18. BLOOD TESTS  &  19. HBA1C
--     One physical table; HbA1c is exposed as a dedicated view so the app's
--     "HbA1c History" screen has a first-class, index-backed source without
--     fragmenting lab storage. (Commercial pattern: store results uniformly,
--     project clinically-special series.)
-- ---------------------------------------------------------------------------
create table blood_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  taken_on date not null check (taken_on <= current_date),
  test test_type not null,
  value numeric(10,2) not null check (value >= 0),
  unit text not null,                     -- '%', 'mmol/mol', 'mmol/L', 'mL/min'…
  reference_low  numeric(10,2),
  reference_high numeric(10,2),
  ordered_by uuid references doctors(id),
  source_clinic text,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Per-analyte plausibility for the clinically critical ones:
  constraint hba1c_pct_bounds check (
    test <> 'hba1c' or unit <> '%' or (value between 3.0 and 20.0)),
  constraint hba1c_ifcc_bounds check (
    test <> 'hba1c' or unit <> 'mmol/mol' or (value between 9 and 195))
);
create index bt_user_test_time_idx on blood_tests (user_id, test, taken_on desc)
  where deleted_at is null;

create view hba1c_history as
  select id, user_id, taken_on, value, unit, source_clinic, note, created_at
  from blood_tests
  where test = 'hba1c' and deleted_at is null;
-- (Views inherit the base table's RLS in Supabase when security_invoker = on.)
alter view hba1c_history set (security_invoker = on);

-- ---------------------------------------------------------------------------
-- 20. EYE CHECKS  &  21. FOOT CHECKS  (annual-cycle diabetes screenings)
-- ---------------------------------------------------------------------------
create table eye_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  checked_on date not null check (checked_on <= current_date),
  provider_id uuid references doctors(id),
  retinopathy_result screening_result,
  notes text check (char_length(notes) <= 2000),
  next_due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index eye_user_time_idx on eye_checks (user_id, checked_on desc) where deleted_at is null;

create table foot_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  checked_on date not null check (checked_on <= current_date),
  provider_id uuid references doctors(id),
  sensation_result   screening_result,
  circulation_result screening_result,
  skin_result        screening_result,
  risk_category text check (risk_category in ('low','moderate','high','active_problem')),
  notes text check (char_length(notes) <= 2000),
  next_due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index foot_user_time_idx on foot_checks (user_id, checked_on desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 22. HOSPITAL VISITS (episodes, distinct from planned appointments)
-- ---------------------------------------------------------------------------
create table hospital_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  hospital_id uuid references hospitals(id),
  admitted_on date not null,
  discharged_on date check (discharged_on is null or discharged_on >= admitted_on),
  reason hospital_reason not null,
  treating_doctor text,
  summary text check (char_length(summary) <= 8000),
  medication_changes text check (char_length(medication_changes) <= 4000),
  letter_path text,                       -- Storage path of scanned discharge letter
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index hv_user_time_idx on hospital_visits (user_id, admitted_on desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 23. EMERGENCY CONTACTS  &  24. NOTES
-- ---------------------------------------------------------------------------
create table emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 160),
  relationship text,
  phone text not null check (phone ~ '^[+0-9() \-]{5,25}$'),
  phone_alt text check (phone_alt ~ '^[+0-9() \-]{5,25}$'),
  priority smallint not null default 1 check (priority between 1 and 9),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index ec_user_idx on emergency_contacts (user_id, priority) where deleted_at is null;

create table notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  noted_at timestamptz not null default now(),
  kind note_kind not null default 'note',
  body text not null check (char_length(body) between 1 and 8000),
  appointment_id uuid references appointments(id),   -- doctor_questions attach here
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index notes_user_time_idx on notes (user_id, noted_at desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 25. AUDIT LOGS (append-only; written only by the trigger, readable by owner)
-- ---------------------------------------------------------------------------
create table audit_logs (
  id          bigint generated always as identity primary key,  -- deliberate:
              -- sequential PK for an append-only log = cheap, ordered, compact
  user_id     uuid not null,
  at          timestamptz not null default now(),
  action      audit_action not null,
  table_name  text not null,
  record_id   uuid not null,
  old_data    jsonb,
  new_data    jsonb
);
create index audit_user_time_idx   on audit_logs (user_id, at desc);
create index audit_record_idx      on audit_logs (table_name, record_id);
-- Scalability: append-only + time-ordered → convert to monthly partitions with
-- a retention policy (e.g. 24 months hot) when volume warrants; BRIN on (at).

-- ---------------------------------------------------------------------------
-- 26. NOTIFICATION HISTORY
-- ---------------------------------------------------------------------------
create table notification_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references patients(id) on delete cascade,
  kind notification_kind not null,
  title text not null,
  body text,
  deep_link text,                          -- '/check/morning', '/calendar?open=…'
  scheduled_for timestamptz,
  status notification_status not null default 'scheduled',
  status_at timestamptz not null default now(),
  related_table text,  related_id uuid,    -- loose ref: appointment, med, etc.
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index nh_user_time_idx    on notification_history (user_id, created_at desc) where deleted_at is null;
create index nh_pending_idx      on notification_history (scheduled_for)
  where deleted_at is null and status = 'scheduled';      -- cron dispatcher scan

-- ---------------------------------------------------------------------------
-- 27. GLOBAL LOOKUPS (read-only reference data, seeded; no user_id)
-- ---------------------------------------------------------------------------
create table lookup_insulin_brands ( id smallint primary key, name text not null,
                                     kind insulin_kind not null, active boolean default true );
create table lookup_bp_bands      ( id smallint primary key, label text not null,
                                     sys_min smallint, sys_max smallint,
                                     dia_min smallint, dia_max smallint, severity smallint );
create table lookup_lab_ranges    ( test test_type primary key, unit text not null,
                                     ref_low numeric, ref_high numeric,
                                     review_frequency_days integer );
create table lookup_site_zones    ( zone injection_site primary key, display_name text,
                                     rest_interval_days smallint not null default 7 );

-- ---------------------------------------------------------------------------
-- 28. ROW LEVEL SECURITY (the actual security model)
-- ---------------------------------------------------------------------------
-- Pattern for every user-owned table (shown once; migration applies to all):
--
--   alter table glucose_readings enable row level security;
--   create policy own_select on glucose_readings for select
--     using (user_id = auth.uid());
--   create policy own_insert on glucose_readings for insert
--     with check (user_id = auth.uid());
--   create policy own_update on glucose_readings for update
--     using (user_id = auth.uid()) with check (user_id = auth.uid());
--   -- NO delete policy: soft delete is an UPDATE of deleted_at.
--   revoke delete on glucose_readings from authenticated, anon;
--
-- patients: same, keyed on id = auth.uid().
-- audit_logs: RLS select using (user_id = auth.uid()); insert only via the
--   security-definer trigger; no update/delete policies at all.
-- lookup_* tables: RLS enabled, select-only policy for authenticated.
--
-- Applied to: patients, glucose_readings, doctors, hospitals, medications,
-- medication_schedules, meals, carbohydrate_items, insulin_doses,
-- glp1_injections, weights, bp_readings, exercise_sessions, water_intake,
-- sleep_records, appointments, blood_tests, eye_checks, foot_checks,
-- hospital_visits, emergency_contacts, notes, notification_history.

-- ---------------------------------------------------------------------------
-- 29. TRIGGER ATTACHMENT (same pair on every domain table)
-- ---------------------------------------------------------------------------
-- for each table T in the list above:
--   create trigger trg_touch before update on T
--     for each row execute function set_updated_at();
--   create trigger trg_audit after insert or update on T
--     for each row execute function write_audit();
-- plus meals: trigger to recompute total_carbs_g when carbohydrate_items change.

-- ---------------------------------------------------------------------------
-- 30. SCHEMA-LEVEL DESIGN NOTES (why it's shaped this way)
-- ---------------------------------------------------------------------------
-- • Client-generated UUIDs everywhere → records can be created offline and
--   sync later with no key remapping. audit_logs is the one identity-PK table
--   because it is server-only and append-only.
-- • Soft delete + trigger audit + no DELETE grant = nothing is ever silently
--   lost; "restore" is a first-class audited action.
-- • Canonical units (mmol/L, kg, cm, g) — conversion is a display concern.
--   CHECK bounds are physiological plausibility, not hard clinical judgments:
--   wide enough to never block a true reading, tight enough to catch typos
--   (68 mmol/L was meant to be 6.8).
-- • Meals/carb items are normalised so a food database, photo logging, or
--   dietitian export can attach later without reshaping history.
-- • HbA1c lives in blood_tests + a projected view: uniform lab storage,
--   first-class app screen, single indexing strategy.
-- • Every hot query is covered by a partial index filtered on
--   deleted_at is null — live-data queries never pay for tombstones.
-- • Sync contract: (updated_at server-bumped) drives delta pulls;
--   (client_updated_at) drives last-write-wins merges; both exist on every
--   syncable table by design.
-- • Growth path is written down where it will be needed: partition
--   glucose_readings when CGM lands; partition audit_logs on volume; add a
--   delegation table for carer/clinician sharing. None require breaking
--   changes — that is the scalability claim, made concrete.
-- ============================================================================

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

-- ============================================================================
-- 0004 — Full notification policy on the server
-- reminder_settings gains the complete client policy as JSON, so the
-- send-reminders function enforces the same rules (per-kind toggles, quiet
-- hours, snoozes) that the device enforces locally. One policy, two engines.
-- ============================================================================
alter table reminder_settings
  add column if not exists prefs jsonb not null default '{}'::jsonb;

comment on column reminder_settings.prefs is
  'Client NotifPrefs mirror: {enabled, quiet:{on,start,end}, snoozeMinutes, snoozedUntil:{rule:iso}, rules:{<rule>:{on,time,day,hoursBefore,daysBefore}}}';

-- ============================================================================
-- 0005 — Feedback channel
-- Users file bugs/ideas/praise from inside the app. Insert-your-own only;
-- reading and triage happen with the service role (dashboard/admin tooling).
-- ============================================================================
create table if not exists feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references patients(id) on delete set null,   -- keep feedback if account goes
  category    text not null check (category in ('bug','idea','praise')),
  message     text not null check (char_length(message) between 4 and 4000),
  meta        jsonb,                       -- opt-in diagnostics: {version, platform, viewport}
  created_at  timestamptz not null default now()
);

alter table feedback enable row level security;

-- Signed-in users may file feedback as themselves and see what they filed.
drop policy if exists feedback_insert_own on feedback;
create policy feedback_insert_own on feedback
  for insert with check (user_id = auth.uid());
drop policy if exists feedback_read_own on feedback;
create policy feedback_read_own on feedback
  for select using (user_id = auth.uid());

grant insert, select on feedback to authenticated;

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
