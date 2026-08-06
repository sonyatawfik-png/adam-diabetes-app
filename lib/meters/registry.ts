/**
 * The provider registry — the ONLY file that grows when a device is added.
 * The wizard renders whatever is here; availability is feature-detected and
 * unavailable options stay visible with an honest reason (hiding them would
 * just make iPhone users think the feature is broken).
 */
import { bluetoothSupported } from "./bluetooth";
import type { MeterProvider } from "./types";

export const PROVIDERS: MeterProvider[] = [
  {
    id: "bluetooth-standard", kind: "bluetooth",
    name: "Bluetooth meter",
    description: "Pulls stored readings straight from any meter speaking the standard Bluetooth glucose profile.",
    available: bluetoothSupported,
    unavailableReason: "This browser can't use Bluetooth (iPhones can't yet) — CSV or photo import works instead."
  },
  {
    id: "csv-any", kind: "csv",
    name: "CSV file",
    description: "Any meter software's export — columns are detected automatically, whatever the brand.",
    available: () => true
  },
  {
    id: "photo", kind: "photo",
    name: "Photo of the meter",
    description: "Snap the screen; the app suggests the number it sees and you confirm it.",
    available: () => typeof window !== "undefined"
  }
];
