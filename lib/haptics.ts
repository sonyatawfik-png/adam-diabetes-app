"use client";
/**
 * Haptic feedback — tiny, consistent vibration vocabulary.
 * navigator.vibrate works on Android (Chrome); iOS Safari ignores it — calls
 * are safe no-ops there, so callers never need to branch by platform.
 */

/** Fire a vibration pattern if the platform supports it. */
function buzz(pattern: number | number[]) {
  try { if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern); } catch { /* no-op */ }
}
/** Light tick — button presses, saves, sheet opens. */
export const tap = () => buzz(10);
/** Rising double — goal reached, achievement unlocked. */
export const success = () => buzz([15, 60, 30]);
/** Firm triple — urgent alerts (low glucose). */
export const warning = () => buzz([80, 60, 80, 60, 80]);
