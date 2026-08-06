/**
 * Photo/OCR adapter — a photo of the meter screen becomes ONE candidate.
 *
 * Honesty first: OCR of seven-segment LCDs is a guess. So the flow is
 * photo → optional OCR suggestion → the person confirms or types the value
 * themselves. The photo never bypasses the keyboard; it assists it. OCR is
 * lazy-loaded (tesseract.js) only when actually used, and its absence or
 * failure degrades to plain typing — never to a blocked import.
 */
export async function ocrGlucoseFromImage(file: File): Promise<{ suggestion: number | null; note: string }> {
  try {
    const { default: Tesseract } = await import("tesseract.js");
    const { data } = await Tesseract.recognize(file, "eng");
    // Every number in frame, then the most glucose-plausible one.
    const numbers = (data.text.match(/\d+[.,]?\d*/g) ?? [])
      .map(s => parseFloat(s.replace(",", ".")))
      .filter(n => !Number.isNaN(n));
    const mmolish = numbers.find(n => n >= 1.1 && n <= 33.3);
    const mgdlish = numbers.find(n => n >= 20 && n <= 600);
    if (mmolish !== undefined) return { suggestion: +mmolish.toFixed(1), note: `Read "${mmolish}" — please confirm against the screen.` };
    if (mgdlish !== undefined) return { suggestion: +(mgdlish / 18.016).toFixed(1), note: `Read "${mgdlish}" (looks like mg/dL, converted) — please confirm.` };
    return { suggestion: null, note: "Couldn't read a number from the photo — type what the screen shows." };
  } catch {
    return { suggestion: null, note: "Text recognition isn't available right now — type what the screen shows." };
  }
}
