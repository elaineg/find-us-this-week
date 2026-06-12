import type { AppData } from "./types";
import { defaultData, MAX_STOPS, newStop } from "./types";

export const STORAGE_KEY = "find-us-this-week:v1";

/**
 * Load saved data, tolerating missing/corrupt entries. Safe to call from a
 * lazy useState initializer; returns defaults when window is unavailable.
 */
export function loadData(): AppData {
  if (typeof window === "undefined") return defaultData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    const base = defaultData();
    const stops = Array.isArray(parsed.stops)
      ? parsed.stops
          .slice(0, MAX_STOPS)
          .map((s) => ({ ...newStop(), ...s }))
      : base.stops;
    return {
      businessName: typeof parsed.businessName === "string" ? parsed.businessName : "",
      stops: stops.length > 0 ? stops : base.stops,
      color1: typeof parsed.color1 === "string" ? parsed.color1 : base.color1,
      color2: typeof parsed.color2 === "string" ? parsed.color2 : base.color2,
      logo: typeof parsed.logo === "string" ? parsed.logo : null,
    };
  } catch {
    return defaultData();
  }
}

/** Persist; returns false if the quota was exceeded (caller may warn). */
export function saveData(data: AppData): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
