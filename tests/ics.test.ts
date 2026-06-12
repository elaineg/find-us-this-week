import { describe, expect, it } from "vitest";
import {
  buildIcs,
  dateForDayInCurrentWeek,
  escapeIcsText,
  foldIcsLine,
  formatIcsDateTime,
} from "@/lib/ics";
import type { Stop } from "@/lib/types";

// Friday, June 12, 2026 — week runs Sun Jun 7 through Sat Jun 13.
const FRI = new Date(2026, 5, 12, 20, 30);

function stop(partial: Partial<Stop>): Stop {
  return {
    id: "x",
    day: 1,
    start: "11:00",
    end: "14:00",
    location: "Somewhere",
    ...partial,
  };
}

describe("dateForDayInCurrentWeek", () => {
  it("maps every weekday to the correct date of the current week", () => {
    expect(dateForDayInCurrentWeek(0, FRI).getDate()).toBe(7); // Sunday
    expect(dateForDayInCurrentWeek(1, FRI).getDate()).toBe(8); // Monday
    expect(dateForDayInCurrentWeek(3, FRI).getDate()).toBe(10); // Wednesday
    expect(dateForDayInCurrentWeek(5, FRI).getDate()).toBe(12); // Friday (today)
    expect(dateForDayInCurrentWeek(6, FRI).getDate()).toBe(13); // Saturday
  });

  it("returns the right weekday for each result", () => {
    for (let d = 0; d < 7; d++) {
      expect(dateForDayInCurrentWeek(d, FRI).getDay()).toBe(d);
    }
  });

  it("works when the reference date is the week start itself (Sunday)", () => {
    const sun = new Date(2026, 5, 7);
    expect(dateForDayInCurrentWeek(0, sun).getDate()).toBe(7);
    expect(dateForDayInCurrentWeek(3, sun).getDate()).toBe(10);
    expect(dateForDayInCurrentWeek(6, sun).getDate()).toBe(13);
  });

  it("handles month boundaries", () => {
    // Wed July 1, 2026: week is Sun Jun 28 – Sat Jul 4.
    const wed = new Date(2026, 6, 1);
    const sunday = dateForDayInCurrentWeek(0, wed);
    expect(sunday.getMonth()).toBe(5);
    expect(sunday.getDate()).toBe(28);
    const saturday = dateForDayInCurrentWeek(6, wed);
    expect(saturday.getMonth()).toBe(6);
    expect(saturday.getDate()).toBe(4);
  });
});

describe("escapeIcsText", () => {
  it("escapes backslash, semicolon, comma and newline", () => {
    expect(escapeIcsText("a,b;c\nd\\e")).toBe("a\\,b\\;c\\nd\\\\e");
  });
  it("handles CRLF as a single newline", () => {
    expect(escapeIcsText("a\r\nb")).toBe("a\\nb");
  });
});

describe("foldIcsLine", () => {
  it("leaves short lines alone", () => {
    expect(foldIcsLine("SUMMARY:Short")).toBe("SUMMARY:Short");
  });
  it("folds long lines with CRLF + space and keeps each segment <= 75 octets", () => {
    const long = "LOCATION:" + "x".repeat(200);
    const folded = foldIcsLine(long);
    const segments = folded.split("\r\n");
    expect(segments.length).toBeGreaterThan(1);
    for (const seg of segments) {
      expect(new TextEncoder().encode(seg).length).toBeLessThanOrEqual(75);
    }
    for (const seg of segments.slice(1)) {
      expect(seg.startsWith(" ")).toBe(true);
    }
    // Unfolding reproduces the original.
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });
});

describe("formatIcsDateTime", () => {
  it("formats local date-times as YYYYMMDDTHHMMSS", () => {
    expect(formatIcsDateTime(new Date(2026, 5, 10), "11:00")).toBe("20260610T110000");
    expect(formatIcsDateTime(new Date(2026, 0, 3), "09:05")).toBe("20260103T090500");
  });
});

describe("buildIcs", () => {
  const stops: Stop[] = [
    stop({ id: "a", day: 3, start: "11:00", end: "14:00", location: "Downtown Plaza" }),
    stop({ id: "b", day: 5, start: "17:00", end: "21:00", location: "Brewery; Yard, North" }),
    stop({ id: "c", day: 6, start: "08:00", end: "13:00", location: "Farmers Market" }),
  ];

  it("emits one VEVENT per stop with correct DTSTART/DTEND/LOCATION", () => {
    const ics = buildIcs("Taco Cart", stops, FRI);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART:20260610T110000");
    expect(ics).toContain("DTEND:20260610T140000");
    expect(ics).toContain("DTSTART:20260612T170000");
    expect(ics).toContain("DTSTART:20260613T080000");
    expect(ics).toContain("LOCATION:Downtown Plaza");
    expect(ics).toContain("LOCATION:Brewery\\; Yard\\, North");
    expect(ics).toContain("SUMMARY:Taco Cart @ Downtown Plaza");
  });

  it("uses CRLF line endings exclusively and ends with CRLF", () => {
    const ics = buildIcs("Taco Cart", stops, FRI);
    expect(ics.endsWith("\r\n")).toBe(true);
    // No bare \n (every \n preceded by \r).
    expect(/[^\r]\n/.test(ics)).toBe(false);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("\r\nEND:VCALENDAR\r\n");
  });

  it("keeps every physical line within 75 octets", () => {
    const longLoc = stop({
      location: "The Extremely Long Farmers Market Pavilion at Riverside Commons West",
    });
    const ics = buildIcs("A Very Long Business Name For Folding Tests", [longLoc], FRI);
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it("rolls DTEND to the next day when end time <= start time (overnight stop)", () => {
    const overnight = stop({ day: 5, start: "20:00", end: "01:00" });
    const ics = buildIcs("Night Truck", [overnight], FRI);
    expect(ics).toContain("DTSTART:20260612T200000");
    expect(ics).toContain("DTEND:20260613T010000");
  });

  it("includes required calendar properties", () => {
    const ics = buildIcs("Taco Cart", stops, FRI);
    expect(ics).toContain("VERSION:2.0");
    expect(ics).toContain("PRODID:");
    for (const ev of ics.split("BEGIN:VEVENT").slice(1)) {
      expect(ev).toContain("UID:");
      expect(ev).toContain("DTSTAMP:");
    }
  });
});
