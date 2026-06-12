import type { Stop } from "./types";

/**
 * ICS (RFC 5545) generation for the current week's stops.
 * All times are emitted as floating local time (no TZID), which Google and
 * Apple Calendar import as the user's local time — correct for "where we'll
 * be this week" events that are inherently local.
 */

/**
 * Date of `day` (JS getDay() index, 0 = Sunday) within the week containing
 * `ref`. Weeks start on Sunday, so on a Sunday-night posting session every
 * Mon–Sat stop lands in the upcoming days.
 */
export function dateForDayInCurrentWeek(day: number, ref: Date): Date {
  const weekStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const d = new Date(weekStart);
  d.setDate(d.getDate() + day);
  return d;
}

/** Escape per RFC 5545 §3.3.11: backslash, semicolon, comma, newline. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * Fold a content line at 74 octets (RFC 5545 §3.1: max 75; continuation
 * lines begin with a single space). Splits on UTF-8 byte length so multi-byte
 * characters are never cut in half.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 74) return line;
  const out: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 74;
  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit) {
      out.push(current);
      current = " ";
      currentBytes = 1;
      limit = 74;
    }
    current += ch;
    currentBytes += chBytes;
  }
  if (current) out.push(current);
  return out.join("\r\n");
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

/** Format a date + "HH:MM" time as an ICS local date-time: YYYYMMDDTHHMMSS */
export function formatIcsDateTime(date: Date, time: string): string {
  const [h, m] = time.split(":").map(Number);
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(h)}${pad2(m)}00`
  );
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Build a complete VCALENDAR with one VEVENT per stop, dated within the week
 * containing `ref`. CRLF line endings throughout. If a stop's end time is at
 * or before its start time, the event is assumed to cross midnight and DTEND
 * moves to the next day.
 */
export function buildIcs(
  businessName: string,
  stops: Stop[],
  ref: Date = new Date()
): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Find Us This Week//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  const dtstamp = formatIcsDateTime(ref, `${pad2(ref.getHours())}:${pad2(ref.getMinutes())}`);
  stops.forEach((stop, i) => {
    const date = dateForDayInCurrentWeek(stop.day, ref);
    const dtstart = formatIcsDateTime(date, stop.start);
    const endDate = new Date(date);
    if (timeToMinutes(stop.end) <= timeToMinutes(stop.start)) {
      endDate.setDate(endDate.getDate() + 1);
    }
    const dtend = formatIcsDateTime(endDate, stop.end);
    const summary = businessName.trim()
      ? `${businessName.trim()} @ ${stop.location}`
      : stop.location;
    lines.push(
      "BEGIN:VEVENT",
      `UID:futw-${dtstart}-${i}@find-us-this-week`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${dtstart}`,
      `DTEND:${dtend}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `LOCATION:${escapeIcsText(stop.location)}`,
      "END:VEVENT"
    );
  });
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
