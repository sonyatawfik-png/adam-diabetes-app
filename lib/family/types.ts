/**
 * Family sharing — shared vocabulary between API routes and screens.
 * Permission labels are plain language (this is Adam's family, not an
 * enterprise IAM console), with one honest sentence about what each grants.
 */
export const PERMISSION_KEYS = [
  "view_glucose", "view_medications", "view_appointments", "view_reports",
  "emergency_alerts", "edit_data", "is_admin"
] as const;
export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type Permissions = Record<PermissionKey, boolean>;

export const PERMISSION_META: Record<PermissionKey, { label: string; desc: string }> = {
  view_glucose:      { label: "See glucose numbers",   desc: "Recent readings and how the week is going." },
  view_medications:  { label: "See medications",       desc: "The medication list and logged insulin doses." },
  view_appointments: { label: "See appointments",      desc: "Upcoming visits and the care team." },
  view_reports:      { label: "See reports",           desc: "The same summaries the doctor gets." },
  emergency_alerts:  { label: "Emergency alerts",      desc: "A notification if Adam logs a low glucose." },
  edit_data:         { label: "Help with logging",     desc: "Can add or fix readings and appointments on Adam's behalf." },
  is_admin:          { label: "Full administrator",    desc: "Everything above, plus managing this family list." }
};

export interface CircleMember {
  id: string; owner_id: string; member_id: string | null;
  invite_email: string; status: "pending" | "active" | "declined" | "revoked";
  invited_at: string; responded_at: string | null;
  view_glucose: boolean; view_medications: boolean; view_appointments: boolean;
  view_reports: boolean; emergency_alerts: boolean; edit_data: boolean; is_admin: boolean;
}
export interface AuditEntry {
  id: number; owner_id: string; actor_id: string; target_email: string | null;
  action: "invited" | "accepted" | "declined" | "permissions_changed" | "revoked";
  details: unknown; at: string;
}

/** Extract just the permission booleans from a circle row. */
export function permsOf(m: CircleMember): Permissions {
  return Object.fromEntries(PERMISSION_KEYS.map(k => [k, m[k]])) as Permissions;
}
/** Short human summary for list rows: "glucose, medications +2 more". */
export function permsSummary(m: CircleMember): string {
  if (m.is_admin) return "Full administrator";
  const on = PERMISSION_KEYS.filter(k => k !== "is_admin" && m[k]).map(k => PERMISSION_META[k].label.toLowerCase());
  return on.length ? on.slice(0, 2).join(", ") + (on.length > 2 ? ` +${on.length - 2} more` : "") : "No access yet";
}
