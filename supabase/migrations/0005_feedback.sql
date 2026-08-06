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
