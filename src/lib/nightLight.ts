import type { Mode } from './scheme.js';

/** This extension's key: the extension sets color-scheme from Night Light's schedule window. */
export const FOLLOW_NIGHT_LIGHT_KEY = 'follow-night-light-schedule';

/** gsd-color's settings (read-only here). */
export const NIGHT_LIGHT_SCHEMA = 'org.gnome.settings-daemon.plugins.color';
export const SCHEDULE_AUTOMATIC_KEY = 'night-light-schedule-automatic';
export const SCHEDULE_FROM_KEY = 'night-light-schedule-from';
export const SCHEDULE_TO_KEY = 'night-light-schedule-to';

/** The dark window `[from, to)` in hours of the day; it wraps midnight when `to < from`. */
export interface Schedule { from: number; to: number }

/** `Sunrise`/`Sunset` of gsd-color; null while the service is not on the bus or has not published them. */
export interface SunTimes { sunrise: number; sunset: number }

export interface ScheduleKeys { automatic: boolean; from: number; to: number }

const norm = (hour: number): number => (hour >= 0 && hour < 24 ? hour : ((hour % 24) + 24) % 24);

/** A Sunrise/Sunset value gsd-color computed (it reports -1 until it has). */
export function usableHour(hour: number): boolean {
  return Number.isFinite(hour) && hour >= 0 && hour < 24;
}

/**
 * The dark window. Automatic: sunset to sunrise when `sun` holds usable values, else (gsd-color
 * reports -1) the manual `from`/`to` keys. Automatic with `sun` null (service absent): null, no
 * schedule. Manual: the `from`/`to` keys.
 */
export function resolveSchedule(keys: ScheduleKeys, sun: SunTimes | null): Schedule | null {
  if (keys.automatic) {
    if (sun === null) return null;
    if (usableHour(sun.sunrise) && usableHour(sun.sunset)) return { from: norm(sun.sunset), to: norm(sun.sunrise) };
  }
  return { from: norm(keys.from), to: norm(keys.to) };
}

/** `hour` (0 <= hour < 24) is in the window; `from === to` is the whole day, as in gsd-color. */
export function inWindow(hour: number, from: number, to: number): boolean {
  if (from === to) return true;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** Hours from `hour` to the next window edge (0 < result <= 24); null when `from === to`. */
export function nextBoundary(hour: number, from: number, to: number): number | null {
  if (from === to) return null;
  const until = (edge: number) => {
    const d = norm(edge - hour);
    return d === 0 ? 24 : d;
  };
  return Math.min(until(from), until(to));
}

/** The mode the schedule asks for at `hour`: dark inside the window. */
export function scheduleMode(hour: number, schedule: Schedule): Mode {
  return inWindow(hour, schedule.from, schedule.to) ? 'dark' : 'light';
}

/**
 * A manual change of color-scheme held until the schedule's next edge: `scheduled` is the mode the
 * schedule asked for when it was made, `until` an epoch ms (Infinity when the schedule has no edge).
 */
export interface Hold { scheduled: Mode; until: number }

/**
 * Hold after color-scheme became `current` outside this extension's writes. A value equal to the
 * scheduled mode holds nothing; a repeated change keeps the earlier hold of the same scheduled mode.
 * `boundaryHours` is `nextBoundary` at `nowMs`.
 */
export function manualChange(hold: Hold | null, scheduled: Mode, current: Mode, nowMs: number, boundaryHours: number | null): Hold | null {
  if (current === scheduled) return null;
  if (hold !== null && hold.scheduled === scheduled && nowMs < hold.until) return hold;
  return { scheduled, until: boundaryHours === null ? Infinity : nowMs + boundaryHours * 3_600_000 };
}

/**
 * What to do when the schedule is evaluated: the hold ends once the scheduled mode differs from the
 * one it was made under or `until` has passed (an edge passed, also while suspended); without a
 * hold, `write` is the scheduled mode when `current` differs from it.
 */
export function reconcile(hold: Hold | null, scheduled: Mode, current: Mode, nowMs: number): { hold: Hold | null; write: Mode | null } {
  const held = hold !== null && hold.scheduled === scheduled && nowMs < hold.until && current !== scheduled;
  if (held) return { hold, write: null };
  return { hold: null, write: current === scheduled ? null : scheduled };
}

/** `HH:MM` for an hour of the day, rounded to the minute. */
export function formatHour(hour: number): string {
  const minutes = Math.round(norm(hour) * 60) % 1440;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** The prefs row's subtitle for the schedule keys. */
export function windowSubtitle(keys: ScheduleKeys): string {
  if (keys.automatic) return 'Dark style from sunset to sunrise';
  if (norm(keys.from) === norm(keys.to)) return 'Dark style all day';
  return `Dark style from ${formatHour(keys.from)} to ${formatHour(keys.to)}`;
}
