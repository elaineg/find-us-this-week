export interface Stop {
  id: string;
  /** Day of week, JS convention: 0 = Sunday … 6 = Saturday. */
  day: number;
  /** "HH:MM" 24h */
  start: string;
  /** "HH:MM" 24h */
  end: string;
  location: string;
}

export interface AppData {
  businessName: string;
  stops: Stop[];
  /** Primary brand color (background), hex like #1a2b3c */
  color1: string;
  /** Accent brand color, hex */
  color2: string;
  /** Downscaled logo as data URL, or null */
  logo: string | null;
}

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const DAY_ABBREV = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
] as const;

/** Dropdown display order: Monday first. Values stay JS getDay() indices. */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const MAX_STOPS = 7;

export function newStop(): Stop {
  return {
    id: Math.random().toString(36).slice(2, 10),
    day: 1,
    start: "11:00",
    end: "14:00",
    location: "",
  };
}

export function defaultData(): AppData {
  return {
    businessName: "",
    stops: [newStop()],
    color1: "#7c2d12",
    color2: "#fbbf24",
    logo: null,
  };
}
