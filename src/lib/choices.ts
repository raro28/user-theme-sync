import { DEFAULT_SHELL_THEME, type TargetId, type ThemeInfo } from './catalog.js';
import { TARGETS } from './targets.js';

/** The '' item of a target whose '' means unset: the key is left as it is. */
export const DONT_CHANGE: ThemeInfo = { id: '', name: 'Don’t change' };

/** Label of the item for a key value that no scanned theme has. */
export function notInstalledName(id: string): string {
  return `${id} (not installed)`;
}

/**
 * Items of a per-mode theme row, '' first. Targets with `emptyIsValue` (shell) keep their own ''
 * item (Default, added when missing); the others get DONT_CHANGE. A non-empty `current` that is
 * not in `themes` follows as `<id> (not installed)`, so the row can select the key's value.
 */
export function themeChoices(target: TargetId, themes: readonly ThemeInfo[], current = ''): ThemeInfo[] {
  const rest = themes.filter(t => t.id !== '');
  const empty = TARGETS[target].emptyIsValue ? (themes.find(t => t.id === '') ?? DEFAULT_SHELL_THEME) : DONT_CHANGE;
  const missing = current !== '' && !rest.some(t => t.id === current) ? [{ id: current, name: notInstalledName(current) }] : [];
  return [{ ...empty }, ...missing, ...rest.map(t => ({ ...t }))];
}
