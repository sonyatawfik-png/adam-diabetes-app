/**
 * Bluetooth adapter — speaks the Bluetooth SIG **standard** Glucose Profile:
 *   Service 0x1808 · Glucose Measurement 0x2A18 · Record Access Control
 *   Point 0x2A52. Any meter implementing the standard works; no vendor SDK,
 *   no manufacturer account, no cloud between the meter and the phone.
 *
 * Availability truth: Web Bluetooth exists on Chrome/Edge (Android, desktop)
 * and is ABSENT on iOS browsers — the UI says so and points to CSV/photo.
 */
import type { Candidate } from "./types";

const GLUCOSE_SERVICE = 0x1808;
const GLUCOSE_MEASUREMENT = 0x2a18;
const RACP = 0x2a52;

export const bluetoothSupported = () =>
  typeof navigator !== "undefined" && "bluetooth" in navigator;

/** IEEE-11073 SFLOAT: 4-bit exponent, 12-bit two's-complement mantissa. */
export function sfloat(raw: number): number {
  let mantissa = raw & 0x0fff;
  if (mantissa >= 0x0800) mantissa -= 0x1000;
  let exponent = raw >> 12;
  if (exponent >= 0x8) exponent -= 0x10;
  return mantissa * Math.pow(10, exponent);
}

/** Parse one Glucose Measurement per the SIG spec. Returns null on non-glucose records. */
function parseMeasurement(dv: DataView): { mmol: number; takenAt: string; raw: string } | null {
  const flags = dv.getUint8(0);
  let o = 3;                                         // flags(1) + sequence(2)
  const year = dv.getUint16(o, true); const month = dv.getUint8(o + 2);
  const day = dv.getUint8(o + 3); const hh = dv.getUint8(o + 4);
  const mm = dv.getUint8(o + 5); const ss = dv.getUint8(o + 6);
  o += 7;
  let minutesOffset = 0;
  if (flags & 0x01) { minutesOffset = dv.getInt16(o, true); o += 2; }
  if (!(flags & 0x02)) return null;                  // no concentration present
  const conc = sfloat(dv.getUint16(o, true));
  const molPerL = Boolean(flags & 0x04);             // 0 = kg/L, 1 = mol/L
  // kg/L → mg/dL is ×100000; mol/L → mmol/L is ×1000; then canonicalise.
  const mmol = molPerL ? conc * 1000 : (conc * 100000) / 18.016;
  const t = new Date(year, month - 1, day, hh, mm + minutesOffset, ss);
  return { mmol: +mmol.toFixed(1), takenAt: t.toISOString(), raw: `seq record · ${molPerL ? "mol/L" : "kg/L"}` };
}

/**
 * Connect and pull every stored record. The user picks the device from the
 * browser's own chooser — the page never scans silently.
 */
export async function pullBluetoothRecords(): Promise<{ device: string; candidates: Candidate[] }> {
  const device = await (navigator as any).bluetooth.requestDevice({
    filters: [{ services: [GLUCOSE_SERVICE] }]
  });
  const server = await device.gatt.connect();
  try {
    const service = await server.getPrimaryService(GLUCOSE_SERVICE);
    const meas = await service.getCharacteristic(GLUCOSE_MEASUREMENT);
    const racp = await service.getCharacteristic(RACP);

    const found: Candidate[] = [];
    let n = 0;
    const done = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => resolve(), 20_000);   // meters can be slow
      meas.addEventListener("characteristicvaluechanged", (e: any) => {
        const parsed = parseMeasurement(e.target.value as DataView);
        if (parsed) found.push({ key: `bt-${n++}`, ...parsed, selected: true });
      });
      racp.addEventListener("characteristicvaluechanged", () => {   // RACP response = transfer complete
        clearTimeout(timeout); resolve();
      });
      racp.startNotifications().catch(reject);
    });
    await meas.startNotifications();
    await racp.writeValue(new Uint8Array([0x01, 0x01]));     // Report all stored records
    await done;
    return { device: device.name ?? "Glucose meter", candidates: found };
  } finally {
    device.gatt.disconnect();
  }
}
