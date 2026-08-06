"use client";
/**
 * The one permission-switch list — used by the invite screen and the member
 * editor so the two can never drift apart in wording or behaviour.
 * Turning on "Full administrator" turns everything on (it implies it all).
 */
import { Switch } from "@/components/ui/switch";
import { PERMISSION_KEYS, PERMISSION_META, type PermissionKey, type Permissions } from "@/lib/family/types";

export function PermissionSwitches({ perms, onChange }: {
  perms: Permissions; onChange: (next: Permissions) => void;
}) {
  function set(key: PermissionKey, v: boolean) {
    onChange(key === "is_admin" && v
      ? Object.fromEntries(PERMISSION_KEYS.map(k => [k, true])) as Permissions
      : { ...perms, [key]: v });
  }
  return (
    <>
      {PERMISSION_KEYS.map((k, i) => (
        <div key={k} className={`flex min-h-[60px] items-center justify-between gap-4 px-5 py-3 ${i > 0 ? "hairline-t" : ""}`}>
          <div>
            <div className="text-sm font-medium">{PERMISSION_META[k].label}</div>
            <div className="text-xs text-mute">{PERMISSION_META[k].desc}</div>
          </div>
          <Switch checked={perms[k]} onChange={v => set(k, v)} label={PERMISSION_META[k].label} />
        </div>
      ))}
    </>
  );
}
