-- ═══════════════════════════════════════════════════════════════════════
--  GLUCOTRACK — NOTIFICATIONS v2 (script 6)
--  Delivery tracking, escalation state, and future native-app transports.
--  Same copy-paste routine as script 1. After running it, re-deploy the
--  send-reminders function (DEPLOYMENT.md optional section) to activate
--  app-closed missed-medication nudges, low-glucose family alerts and
--  escalation.
-- ═══════════════════════════════════════════════════════════════════════

-- ============================================================================
-- 0008 — NOTIFICATIONS v2: transports, delivery tracking, escalation state
--
-- Transport reality (documented, not hand-waved):
--  • Web (this PWA): Web Push/VAPID — Apple delivers it via APNs for
--    installed PWAs (iOS 16.4+); Chrome/Android via FCM's web endpoint.
--  • 'fcm' transport: for FUTURE native apps registering FCM device tokens.
--    The send pipeline branches per row; web rows keep working unchanged.
-- ============================================================================

-- Which pipe reaches this device.
alter table push_subscriptions add column if not exists transport text
  not null default 'webpush' check (transport in ('webpush','fcm'));
-- FCM device token (native apps). Web Push rows leave it null.
alter table push_subscriptions add column if not exists fcm_token text;
-- A webpush row needs endpoint keys; an fcm row needs a token.
alter table push_subscriptions alter column p256dh drop not null;
alter table push_subscriptions alter column auth drop not null;

-- Delivery funnel timestamps for analytics + escalation decisions.
alter table notification_history add column if not exists delivered_at timestamptz;
alter table notification_history add column if not exists opened_at timestamptz;
-- Escalation bookkeeping: how many times this alert has been re-sent.
alter table notification_history add column if not exists escalation_count smallint not null default 0;

-- The owner may update ONLY the funnel fields on their own rows (the client
-- reports delivered/opened); everything else stays server-written.
drop policy if exists nh_owner_track on notification_history;
create policy nh_owner_track on notification_history for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant update (delivered_at, opened_at, status, status_at, client_updated_at, updated_at)
  on notification_history to authenticated;

-- Escalation scan: unacknowledged critical alerts, cheap to find.
create index if not exists nh_escalation_idx on notification_history (kind, created_at)
  where opened_at is null and status = 'sent';
