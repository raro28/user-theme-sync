import type { Mode } from './scheme.js';

/** This extension's key: color-scheme follows Night Light, and turning it on turns Night Light on. */
export const FOLLOW_NIGHT_LIGHT_KEY = 'follow-night-light';

/** gsd-color's schema and the key that switches Night Light on. */
export const NIGHT_LIGHT_SCHEMA = 'org.gnome.settings-daemon.plugins.color';
export const NIGHT_LIGHT_ENABLED_KEY = 'night-light-enabled';

/**
 * The color-scheme value to write when gsd-color's `NightLightActive` is `active`: `prefer-dark`
 * while it is on, `default` while it is off; null when `current` already is that mode (so
 * `prefer-light` is not rewritten to `default`).
 */
export function schemeForNightLight(active: boolean, current: Mode): 'prefer-dark' | 'default' | null {
  if ((current === 'dark') === active) return null;
  return active ? 'prefer-dark' : 'default';
}

/** gsd-color's Night Light keys the row summarizes. */
export const SCHEDULE_AUTOMATIC_KEY = 'night-light-schedule-automatic';
export const SCHEDULE_FROM_KEY = 'night-light-schedule-from';
export const SCHEDULE_TO_KEY = 'night-light-schedule-to';

export interface NightLightKeys { enabled: boolean; automatic: boolean; from: number; to: number }

/** `HH:MM` for an hour of the day (a double, 0 to 24), rounded to the minute. */
export function formatHour(hour: number): string {
  const minutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Night Light's current schedule for the prefs row: off, sunset to sunrise, or the manual hours. */
export function nightLightSummary(keys: NightLightKeys): string {
  if (!keys.enabled) return 'Night Light is off';
  if (keys.automatic) return 'Sunset to sunrise';
  return `${formatHour(keys.from)} – ${formatHour(keys.to)}`;
}
