import { describe, expect, it } from "vitest";
import {
  ellipsize,
  formatTime,
  formatTimeRange,
  luminance,
  readableTextColor,
  wrapText,
} from "@/lib/textfit";

// Fake measurer: every character is 10px wide.
const measure = (t: string) => t.length * 10;

describe("ellipsize", () => {
  it("returns text unchanged when it fits", () => {
    expect(ellipsize("hello", 100, measure)).toBe("hello");
  });
  it("truncates with an ellipsis to fit maxWidth", () => {
    const out = ellipsize("a very long location name", 100, measure);
    expect(out.endsWith("…")).toBe(true);
    expect(measure(out)).toBeLessThanOrEqual(100);
  });
  it("never returns wider than maxWidth even for tiny widths", () => {
    const out = ellipsize("abcdef", 20, measure);
    expect(measure(out)).toBeLessThanOrEqual(20);
  });
});

describe("wrapText", () => {
  it("wraps words across lines within maxWidth", () => {
    const lines = wrapText("one two three four", 90, 5, measure);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(90);
    expect(lines.join(" ")).toBe("one two three four");
  });
  it("ellipsizes the last allowed line when content remains", () => {
    const lines = wrapText(
      "Riverside Commons Farmers Market Pavilion West Entrance",
      120,
      2,
      measure
    );
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(120);
  });
  it("hard-breaks single words wider than a line", () => {
    const lines = wrapText("Supercalifragilistic", 80, 5, measure);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(80);
    expect(lines.length).toBeGreaterThan(1);
  });
  it("returns empty array for blank input", () => {
    expect(wrapText("   ", 100, 2, measure)).toEqual([]);
  });
  it("never exceeds maxLines", () => {
    const lines = wrapText("a b c d e f g h i j k l m n o p", 30, 3, measure);
    expect(lines.length).toBeLessThanOrEqual(3);
  });
});

describe("formatTime / formatTimeRange", () => {
  it("formats 24h times compactly in 12h style", () => {
    expect(formatTime("11:00")).toBe("11am");
    expect(formatTime("14:05")).toBe("2:05pm");
    expect(formatTime("12:00")).toBe("12pm");
    expect(formatTime("00:30")).toBe("12:30am");
  });
  it("builds ranges with an en dash", () => {
    expect(formatTimeRange("11:00", "14:00")).toBe("11am–2pm");
  });
});

describe("readableTextColor", () => {
  it("uses white text on dark backgrounds", () => {
    expect(readableTextColor("#7c2d12")).toBe("#ffffff");
    expect(readableTextColor("#000000")).toBe("#ffffff");
  });
  it("uses dark text on light backgrounds", () => {
    expect(readableTextColor("#fbbf24")).toBe("#111111");
    expect(readableTextColor("#ffffff")).toBe("#111111");
  });
  it("luminance is monotone black -> white", () => {
    expect(luminance("#000000")).toBeLessThan(luminance("#888888"));
    expect(luminance("#888888")).toBeLessThan(luminance("#ffffff"));
  });
});
