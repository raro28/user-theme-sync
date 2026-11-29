import type { TargetId } from './catalog.js';
import type { Mode } from './scheme.js';
import { LIBADWAITA_ENABLED_KEY, TARGET_IDS, TARGETS, parseSettingsKey } from './targets.js';

export interface TargetSettings { enabled: boolean; light: string; dark: string }
export type SettingsSnapshot = Readonly<Record<TargetId, TargetSettings>>;

export interface Write { target: TargetId; schema: string; key: string; value: string }

/**
 * Writes for `mode`: one per enabled target with a value, restricted to `only` when given.
 * '' is skipped except for targets with `emptyIsValue` (shell: '' = Default).
 */
export function planApply(mode: Mode, snapshot: SettingsSnapshot, only: readonly TargetId[] = TARGET_IDS): Write[] {
  const writes: Write[] = [];
  for (const target of TARGET_IDS) {
    if (!only.includes(target)) continue;
    const s = snapshot[target];
    const value = s[mode];
    if (!s.enabled || (value === '' && !TARGETS[target].emptyIsValue)) continue;
    writes.push({ target, schema: TARGETS[target].schema, key: TARGETS[target].key, value });
  }
  return writes;
}

export interface KeyChangeEffect {
  /** Targets to re-apply via planApply(mode, snapshot, targets). */
  targets: TargetId[];
  /** Whether the libadwaita override must be re-synced. */
  libadwaita: boolean;
}

/**
 * What a change of this extension's settings key `key` re-applies while `mode` is active.
 * `<t>-enabled` and `<t>-<mode>` re-apply t; `<t>-<other mode>` re-applies nothing;
 * the libadwaita override (both modes) follows `gtk-theme-light`, `gtk-theme-dark` and `libadwaita-enabled`.
 */
export function effectOfKeyChange(key: string, mode: Mode): KeyChangeEffect {
  if (key === LIBADWAITA_ENABLED_KEY) return { targets: [], libadwaita: true };
  const parsed = parseSettingsKey(key);
  const libadwaita = parsed?.target === 'gtk' && parsed.field !== 'enabled';
  if (!parsed || (parsed.field !== 'enabled' && parsed.field !== mode)) return { targets: [], libadwaita };
  return { targets: [parsed.target], libadwaita };
}

/**
 * Targets held back while their consumer is not running: User Themes' `disable()` (on lock, or
 * when the user disables it) leaves its `changed::name` handler connected with null settings, so a
 * `name` write while it is not ACTIVE makes that handler throw.
 */
export const DEFERRABLE_TARGETS: readonly TargetId[] = ['shell'];

/** Splits `targets` into those written now and, when `hold`, the deferred DEFERRABLE_TARGETS. */
export function splitDeferred(targets: readonly TargetId[], hold: boolean): { now: TargetId[]; deferred: TargetId[] } {
  if (!hold) return { now: [...targets], deferred: [] };
  return {
    now: targets.filter(t => !DEFERRABLE_TARGETS.includes(t)),
    deferred: targets.filter(t => DEFERRABLE_TARGETS.includes(t)),
  };
}
