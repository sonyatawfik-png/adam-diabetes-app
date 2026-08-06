-- ═══════════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — FAMILY SHARING (script 4)
--
--  WHAT THIS DOES: adds the family-sharing feature — invitations, individual
--  permissions, and a full history of every change. Run it once, the same
--  copy-paste way as script 1. Existing data is untouched.
-- ═══════════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0006 — FAMILY SHARING
--
-- Design notes (how this fits the existing architecture):
--  • Adam's own devices keep using the local-first sync engine untouched.
--    Family members NEVER sync his data locally — they read it live through
--    new share-aware SELECT policies + server routes. No sync changes.
--  • Every sharing state change (invite/accept/decline/permission edit/
--    revoke) happens through SECURITY DEFINER functions that write the
--    sharing audit entry in the SAME transaction — logging cannot be skipped.
--  • Default deny: a family member with a row but no granted booleans can
--    see nothing. Revoke flips status and access dies on the next query.
-- ============================================================================

-- ── 1. THE CIRCLE ────────────────────────────────────────────────────────────
create table if not exists care_circle_members (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references patients(id) on delete cascade,
  member_id         uuid references patients(id) on delete cascade,  -- null until account linked
  invite_email      text not null check (invite_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status            text not null default 'pending'
                    check (status in ('pending','active','declined','revoked')),
  -- Individual permissions. Default deny on every axis.
  view_glucose      boolean not null default false,
  view_medications  boolean not null default false,
  view_appointments boolean not null default false,
  view_reports      boolean not null default false,
  emergency_alerts  boolean not null default false,
  edit_data         boolean not null default false,
  is_admin          boolean not null default false,   -- implies every permission above
  invited_at        timestamptz not null default now(),
  responded_at      timestamptz,
  revoked_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint no_self_share check (member_id is distinct from owner_id),
  constraint one_invite_per_email unique (owner_id, invite_email)
);
create index if not exists ccm_member_idx on care_circle_members (member_id) where status = 'active';
create index if not exists ccm_owner_idx  on care_circle_members (owner_id);
drop trigger if exists trg_touch on care_circle_members;
create trigger trg_touch before update on care_circle_members
  for each row execute function set_updated_at();

-- ── 2. THE SHARING AUDIT LOG ────────────────────────────────────────────────
create table if not exists sharing_audit_log (
  id          bigint generated always as identity primary key,
  owner_id    uuid not null,          -- whose data the change concerns (Adam)
  actor_id    uuid not null,          -- who made the change
  member_id   uuid,                   -- the circle row affected
  target_email text,
  action      text not null check (action in
              ('invited','accepted','declined','permissions_changed','revoked')),
  details     jsonb,                  -- e.g. {"before":{...},"after":{...}}
  at          timestamptz not null default now()
);
create index if not exists sal_owner_idx on sharing_audit_log (owner_id, at desc);

-- ── 3. PERMISSION CHECK — the one gate every policy calls ──────────────────
-- SECURITY DEFINER so data-table policies can consult the circle without
-- recursive RLS. STABLE so the planner caches it per statement.
create or replace function public.has_share_permission(p_owner uuid, p_perm text)
returns boolean
language plpgsql security definer stable set search_path = public
as $$
declare ok boolean;
begin
  if auth.uid() is null then return false; end if;
  if auth.uid() = p_owner then return true; end if;   -- owners always pass
  execute format(
    'select exists(select 1 from care_circle_members
       where owner_id = $1 and member_id = $2 and status = ''active''
         and (is_admin or %I))', p_perm)
    into ok using p_owner, auth.uid();
  return coalesce(ok, false);
end $$;

-- ── 4. RLS ON THE NEW TABLES ────────────────────────────────────────────────
alter table care_circle_members enable row level security;
alter table sharing_audit_log   enable row level security;

-- Owners and admins see the whole circle; a member/invitee sees their own row
-- (matched by linked account OR by the email on their JWT, so the invitation
-- is visible before it's accepted).
drop policy if exists ccm_select on care_circle_members;
create policy ccm_select on care_circle_members for select using (
  owner_id = auth.uid()
  or member_id = auth.uid()
  or lower(invite_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  or has_share_permission(owner_id, 'is_admin')
);
-- No INSERT/UPDATE/DELETE policies: all writes go through the RPCs below,
-- which run as definer. The audit trail therefore cannot be bypassed.
grant select on care_circle_members to authenticated;

drop policy if exists sal_select on sharing_audit_log;
create policy sal_select on sharing_audit_log for select using (
  owner_id = auth.uid() or actor_id = auth.uid() or has_share_permission(owner_id, 'is_admin')
);
grant select on sharing_audit_log to authenticated;

-- ── 5. STATE-CHANGE RPCs (each logs atomically) ─────────────────────────────

/* Invite someone into the circle. Caller must be the owner or an admin.
   Links member_id immediately if an account with that email already exists.
   Returns the new row id. */
create or replace function public.family_invite(p_owner uuid, p_email text, p_perms jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_member uuid;
begin
  if not (auth.uid() = p_owner or has_share_permission(p_owner, 'is_admin')) then
    raise exception 'not allowed';
  end if;
  if lower(p_email) = lower(coalesce(auth.jwt() ->> 'email','')) then
    raise exception 'cannot invite yourself';
  end if;
  select id into v_member from auth.users where lower(email) = lower(p_email);

  insert into care_circle_members
    (owner_id, member_id, invite_email, status,
     view_glucose, view_medications, view_appointments, view_reports,
     emergency_alerts, edit_data, is_admin)
  values
    (p_owner, v_member, lower(p_email), 'pending',
     coalesce((p_perms->>'view_glucose')::boolean, false),
     coalesce((p_perms->>'view_medications')::boolean, false),
     coalesce((p_perms->>'view_appointments')::boolean, false),
     coalesce((p_perms->>'view_reports')::boolean, false),
     coalesce((p_perms->>'emergency_alerts')::boolean, false),
     coalesce((p_perms->>'edit_data')::boolean, false),
     coalesce((p_perms->>'is_admin')::boolean, false))
  returning id into v_id;

  insert into sharing_audit_log (owner_id, actor_id, member_id, target_email, action, details)
  values (p_owner, auth.uid(), v_id, lower(p_email), 'invited', p_perms);
  return v_id;
end $$;

/* Accept or decline an invitation addressed to the caller. */
create or replace function public.family_respond(p_id uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare r care_circle_members;
begin
  select * into r from care_circle_members where id = p_id and status = 'pending'
    and (member_id = auth.uid()
         or lower(invite_email) = lower(coalesce(auth.jwt() ->> 'email','')));
  if r.id is null then raise exception 'invitation not found'; end if;

  update care_circle_members
     set status = case when p_accept then 'active' else 'declined' end,
         member_id = auth.uid(),
         responded_at = now()
   where id = p_id;

  insert into sharing_audit_log (owner_id, actor_id, member_id, target_email, action)
  values (r.owner_id, auth.uid(), p_id, r.invite_email,
          case when p_accept then 'accepted' else 'declined' end);
end $$;

/* Change a member's permissions. Owner or admin only. Logs before/after. */
create or replace function public.family_update_permissions(p_id uuid, p_perms jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare r care_circle_members; v_before jsonb;
begin
  select * into r from care_circle_members where id = p_id;
  if r.id is null then raise exception 'member not found'; end if;
  if not (auth.uid() = r.owner_id or has_share_permission(r.owner_id, 'is_admin')) then
    raise exception 'not allowed';
  end if;
  v_before := jsonb_build_object(
    'view_glucose', r.view_glucose, 'view_medications', r.view_medications,
    'view_appointments', r.view_appointments, 'view_reports', r.view_reports,
    'emergency_alerts', r.emergency_alerts, 'edit_data', r.edit_data, 'is_admin', r.is_admin);

  update care_circle_members set
    view_glucose      = coalesce((p_perms->>'view_glucose')::boolean, view_glucose),
    view_medications  = coalesce((p_perms->>'view_medications')::boolean, view_medications),
    view_appointments = coalesce((p_perms->>'view_appointments')::boolean, view_appointments),
    view_reports      = coalesce((p_perms->>'view_reports')::boolean, view_reports),
    emergency_alerts  = coalesce((p_perms->>'emergency_alerts')::boolean, emergency_alerts),
    edit_data         = coalesce((p_perms->>'edit_data')::boolean, edit_data),
    is_admin          = coalesce((p_perms->>'is_admin')::boolean, is_admin)
  where id = p_id;

  insert into sharing_audit_log (owner_id, actor_id, member_id, target_email, action, details)
  values (r.owner_id, auth.uid(), p_id, r.invite_email, 'permissions_changed',
          jsonb_build_object('before', v_before, 'after', p_perms));
end $$;

/* Revoke access. Owner or admin (admins cannot revoke themselves-as-owner). */
create or replace function public.family_revoke(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare r care_circle_members;
begin
  select * into r from care_circle_members where id = p_id;
  if r.id is null then raise exception 'member not found'; end if;
  if not (auth.uid() = r.owner_id or has_share_permission(r.owner_id, 'is_admin')) then
    raise exception 'not allowed';
  end if;
  update care_circle_members set status = 'revoked', revoked_at = now() where id = p_id;
  insert into sharing_audit_log (owner_id, actor_id, member_id, target_email, action)
  values (r.owner_id, auth.uid(), p_id, r.invite_email, 'revoked');
end $$;

grant execute on function family_invite(uuid, text, jsonb),
                          family_respond(uuid, boolean),
                          family_update_permissions(uuid, jsonb),
                          family_revoke(uuid) to authenticated;

-- ── 6. SHARE-AWARE POLICIES ON EXISTING DATA (additive — nothing removed) ──
-- View permissions map to table groups:
--   view_glucose      → glucose_readings
--   view_medications  → medications, insulin_doses, glp1_injections
--   view_appointments → appointments, doctors
-- (view_reports gates the computed summary endpoint, not raw tables.)
drop policy if exists share_select_glucose on glucose_readings;
create policy share_select_glucose on glucose_readings for select
  using (has_share_permission(user_id, 'view_glucose'));

drop policy if exists share_select_meds on medications;
create policy share_select_meds on medications for select
  using (has_share_permission(user_id, 'view_medications'));
drop policy if exists share_select_doses on insulin_doses;
create policy share_select_doses on insulin_doses for select
  using (has_share_permission(user_id, 'view_medications'));
drop policy if exists share_select_glp1 on glp1_injections;
create policy share_select_glp1 on glp1_injections for select
  using (has_share_permission(user_id, 'view_medications'));

drop policy if exists share_select_appts on appointments;
create policy share_select_appts on appointments for select
  using (has_share_permission(user_id, 'view_appointments'));
drop policy if exists share_select_doctors on doctors;
create policy share_select_doctors on doctors for select
  using (has_share_permission(user_id, 'view_appointments'));

-- Edit permission: family can add/correct core entries ON ADAM'S BEHALF.
-- WITH CHECK pins user_id to the owner — a member can never write rows
-- attributed to anyone who hasn't granted them edit access.
drop policy if exists share_write_glucose on glucose_readings;
create policy share_write_glucose on glucose_readings for insert
  with check (has_share_permission(user_id, 'edit_data'));
drop policy if exists share_update_glucose on glucose_readings;
create policy share_update_glucose on glucose_readings for update
  using (has_share_permission(user_id, 'edit_data'))
  with check (has_share_permission(user_id, 'edit_data'));
drop policy if exists share_write_appts on appointments;
create policy share_write_appts on appointments for insert
  with check (has_share_permission(user_id, 'edit_data'));
drop policy if exists share_update_appts on appointments;
create policy share_update_appts on appointments for update
  using (has_share_permission(user_id, 'edit_data'))
  with check (has_share_permission(user_id, 'edit_data'));

-- ── 7. AUDIT ATTRIBUTION (necessary modification to an existing table) ─────
-- write_audit recorded the row OWNER; with family editing, the ACTOR matters.
alter table audit_logs add column if not exists actor_id uuid;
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
  insert into audit_logs(user_id, actor_id, action, table_name, record_id, old_data, new_data)
  values (coalesce(new.user_id, old.user_id), auth.uid(), v_action, tg_table_name,
          new.id,
          case when tg_op = 'UPDATE' then to_jsonb(old) end,
          to_jsonb(new));
  return new;
end $$;

-- Circle members may read the owner's patients row (name + targets — the
-- context their shared view needs). Lives here because this script owns
-- care_circle_members; the security-hardening script applies the same
-- policy conditionally for deployments that installed family sharing first.
drop policy if exists share_select_patients on patients;
create policy share_select_patients on patients for select using (
  exists (select 1 from care_circle_members
          where owner_id = patients.id and member_id = auth.uid() and status = 'active')
);
