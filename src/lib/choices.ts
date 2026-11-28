import { DEFAULT_SHELL_THEME, type TargetId, type ThemeInfo } from './catalog.js';
import { TARGETS } from './targets.js';

/** The '' item of a target whose '' means unset: the key is left as it is. */
export const DONT_CHANGE: ThemeInfo = { id: '', name: 'Don’t change' };

/**
 * Items of a per-mode theme row, '' first. Targets with `emptyIsValue` (shell) keep their own ''
 * item (Default, added when missing); the others get DONT_CHANGE.
 */
export function themeChoices(target: TargetId, themes: readonly ThemeInfo[]): ThemeInfo[] {
  const rest = themes.filter(t => t.id !== '');
  const empty = TARGETS[target].emptyIsValue ? (themes.find(t => t.id === '') ?? DEFAULT_SHELL_THEME) : DONT_CHANGE;
  return [{ ...empty }, ...rest.map(t => ({ ...t }))];
}
