/**
 * Pure text-layout helpers for canvas rendering. A `measure` function
 * (text → pixel width at the current font) is injected so these are
 * unit-testable without a real canvas.
 */

export type Measure = (text: string) => number;

const ELLIPSIS = "…";

/**
 * Truncate `text` with an ellipsis so it measures at most `maxWidth`.
 * Returns the text unchanged when it already fits.
 */
export function ellipsize(text: string, maxWidth: number, measure: Measure): string {
  if (measure(text) <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  // Largest prefix such that prefix + ellipsis fits.
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(text.slice(0, mid).trimEnd() + ELLIPSIS) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + ELLIPSIS;
}

/**
 * Word-wrap `text` into at most `maxLines` lines of width <= `maxWidth`.
 * The final line is ellipsized if content remains. Words longer than a line
 * are hard-broken. Never returns a line wider than maxWidth (per `measure`).
 */
export function wrapText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: Measure
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (let i = 0; i < words.length; i++) {
    let word = words[i];
    // Hard-break a single word that is wider than the line by itself.
    while (current === "" && measure(word) > maxWidth && word.length > 1) {
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut)) > maxWidth) cut--;
      if (lines.length === maxLines - 1) {
        lines.push(ellipsize(word, maxWidth, measure));
        return lines;
      }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const candidate = current === "" ? word : `${current} ${word}`;
    if (measure(candidate) <= maxWidth || current === "") {
      current = candidate;
    } else {
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i)].join(" ");
        lines.push(ellipsize(rest, maxWidth, measure));
        return lines;
      }
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    if (lines.length >= maxLines) return lines;
    if (lines.length === maxLines - 1 && measure(current) > maxWidth) {
      lines.push(ellipsize(current, maxWidth, measure));
    } else {
      lines.push(measure(current) > maxWidth ? ellipsize(current, maxWidth, measure) : current);
    }
  }
  return lines;
}

/** Format "HH:MM" (24h) compactly in 12h style: "11am", "2:30pm". */
export function formatTime(time: string): string {
  const [hRaw, m] = time.split(":").map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(m)) return time;
  const period = hRaw < 12 ? "am" : "pm";
  let h = hRaw % 12;
  if (h === 0) h = 12;
  return m === 0 ? `${h}${period}` : `${h}:${m.toString().padStart(2, "0")}${period}`;
}

/** "11am–2pm" style range. */
export function formatTimeRange(start: string, end: string): string {
  return `${formatTime(start)}–${formatTime(end)}`;
}

/** Relative luminance (sRGB) of a #rrggbb color, 0–1. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return (
    0.2126 * channel((n >> 16) & 0xff) +
    0.7152 * channel((n >> 8) & 0xff) +
    0.0722 * channel(n & 0xff)
  );
}

/** Black or white, whichever reads better on `bg`. */
export function readableTextColor(bg: string): string {
  return luminance(bg) > 0.4 ? "#111111" : "#ffffff";
}
