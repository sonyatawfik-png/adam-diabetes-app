-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — SAFETY PLAN (script 9)
--  Lets family you trust with emergency alerts see your safety plan.
--  Same copy-paste routine as script 1.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0011 — SAFETY PLAN mirror
-- The plan lives on-device; this mirror exists for ONE reason: family
-- members Adam trusts with emergency alerts can read it when it matters.
-- ============================================================================
create table if not exists safety_plans (
  user_id    uuid primary key references patients(id) on delete cascade,
  plan       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table safety_plans enable row level security;
drop policy if exists sp_owner on safety_plans;
create policy sp_owner on safety_plans
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Emergency-trusted family may read (same trust as receiving the alert).
drop policy if exists sp_family on safety_plans;
create policy sp_family on safety_plans for select
  using (has_share_permission(user_id, 'emergency_alerts'));
grant select, insert, update on safety_plans to authenticated;
