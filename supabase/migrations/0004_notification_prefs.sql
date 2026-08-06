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
