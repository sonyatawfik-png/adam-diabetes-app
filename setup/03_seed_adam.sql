-- ═══════════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — ADAM'S STARTING DATA (script 3 of 3)
--
--  WHAT THIS DOES: fills in Adam's profile, his four medications, his care
--  team, and his reminder times — so his account is ready on day one.
--
--  ⚠ BEFORE RUNNING — two things:
--    1. Adam (or you, on his behalf) must have SIGNED UP in the app first,
--       and clicked the confirmation link in the email. This script finds
--       his account by email address.
--    2. On the line just below that says ADAM_EMAIL_HERE, replace it with
--       the exact email he signed up with — keep the quotes!
--
--  Then paste the whole file into SQL Editor and click Run, like script 1.
--  Safe to run twice: it skips anything already present.
--
--  ✎ EDIT ME IF NEEDED: the doses, medications, and doctors below match what
--  Adam's family described. If his prescriptions differ, change the text —
--  it's just words between quotes. When in doubt, his medication list from
--  the pharmacy is the source of truth.
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  adam uuid;
  dr_endo uuid;
begin
  -- Find Adam's account by the email he signed up with. ▼▼▼ EDIT THIS LINE ▼▼▼
  select id into adam from auth.users where email = 'ADAM_EMAIL_HERE';
  -- ▲▲▲ EDIT THE LINE ABOVE ▲▲▲

  if adam is null then
    raise exception 'No account found for that email. Has Adam signed up and confirmed his email? Did you replace ADAM_EMAIL_HERE?';
  end if;

  -- ── Profile: name, diabetes type, sensible starting targets ──────────────
  update patients set
    display_name  = 'Adam',
    diabetes_type = 'type_2',
    unit_pref     = 'mmol_l'
  where id = adam;

  -- ── Care team ─────────────────────────────────────────────────────────────
  -- (Replace names/phones with Adam's real doctors — same pattern.)
  insert into doctors (user_id, full_name, role, is_primary)
  select adam, 'Dr Chen', 'endocrinologist', true
  where not exists (select 1 from doctors where user_id = adam and full_name = 'Dr Chen');

  insert into doctors (user_id, full_name, role, is_primary)
  select adam, 'Dr Patel', 'gp', false
  where not exists (select 1 from doctors where user_id = adam and full_name = 'Dr Patel');

  select id into dr_endo from doctors where user_id = adam and full_name = 'Dr Chen' limit 1;

  -- ── Adam's medications ────────────────────────────────────────────────────
  -- Mealtime insulin, taken with breakfast, lunch and dinner.
  insert into medications (user_id, name, strength, form, is_insulin, prescriber_id, note)
  select adam, 'NovoRapid', '100 IU/mL', 'pen', true, dr_endo,
         'Mealtime insulin — with breakfast, lunch and dinner'
  where not exists (select 1 from medications where user_id = adam and name = 'NovoRapid' and deleted_at is null);

  -- Background insulin, once at bedtime.
  insert into medications (user_id, name, strength, form, is_insulin, prescriber_id, note)
  select adam, 'Lantus', '100 IU/mL', 'pen', true, dr_endo,
         'Background insulin — once at bedtime'
  where not exists (select 1 from medications where user_id = adam and name = 'Lantus' and deleted_at is null);

  -- Ozempic, once a week.
  insert into medications (user_id, name, strength, form, is_insulin, prescriber_id, note)
  select adam, 'Ozempic', '1.0 mg', 'pen', false, dr_endo,
         'Once a week — helps the body use its own insulin better'
  where not exists (select 1 from medications where user_id = adam and name = 'Ozempic' and deleted_at is null);

  -- Metformin tablets, morning and evening.
  insert into medications (user_id, name, strength, form, is_insulin, note)
  select adam, 'Metformin', '500 mg', 'tablet', false,
         'With breakfast and dinner'
  where not exists (select 1 from medications where user_id = adam and name = 'Metformin' and deleted_at is null);

  -- ── Reminder times (Adam can change every one of these in the app) ───────
  insert into reminder_settings (user_id, timezone, morning_at, lunch_at, dinner_at, bedtime_at, appt_hours_before)
  values (adam, 'Australia/Melbourne', '07:30', '12:30', '18:30', '22:00', 24)
  on conflict (user_id) do nothing;

  raise notice 'Done — Adam''s profile, medications, care team and reminders are set.';
end $$;
