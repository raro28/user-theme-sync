/** ExtensionState values in GNOME 51 misc/extensionUtils.js. */
export const EXTENSION_STATE = { ACTIVE: 1, ERROR: 3, OUT_OF_DATE: 4 } as const;

/** What the shell reports for an extension: running, failed to load, anything else, or not known. */
export type ExtensionRunState = 'active' | 'failed' | 'inactive' | 'unknown';

/** `state` from org.gnome.Shell.Extensions GetExtensionInfo; null when not reported. */
export function extensionRunState(state: number | null): ExtensionRunState {
  if (state === null) return 'unknown';
  if (state === EXTENSION_STATE.ACTIVE) return 'active';
  if (state === EXTENSION_STATE.ERROR || state === EXTENSION_STATE.OUT_OF_DATE) return 'failed';
  return 'inactive';
}

export interface ExtensionStatus {
  /**
   * User Themes: schema `org.gnome.shell.extensions.user-theme` is installed (the shell target can
   * be written). Per-Monitor Wallpaper: its `metadata.json` is installed.
   */
  installed: boolean;
  /** UUID is in org.gnome.shell enabled-extensions and not in disabled-extensions. */
  enabled: boolean;
  /** As reported by the shell. */
  state: ExtensionRunState;
}

export type UserThemesStatus = ExtensionStatus;

/**
 * Why an extension is not running, else 'ok' (ACTIVE). 'unknown' state (shell not reachable)
 * trusts `enabled`.
 */
export type ExtensionProblem = 'ok' | 'not-installed' | 'failed' | 'disabled' | 'not-running';

export function extensionProblem(s: ExtensionStatus): ExtensionProblem {
  if (!s.installed) return 'not-installed';
  if (s.state === 'active') return 'ok';
  if (s.state === 'failed') return 'failed';
  if (!s.enabled) return 'disabled';
  return s.state === 'unknown' ? 'ok' : 'not-running';
}

/**
 * Banner shown while the shell target is on and User Themes is not ACTIVE (the runtime writes the
 * shell theme only then): its `extensionProblem`.
 */
export type UserThemesBannerKind = 'hidden' | Exclude<ExtensionProblem, 'ok'>;

export function userThemesBannerKind(shellEnabled: boolean, s: UserThemesStatus): UserThemesBannerKind {
  const problem = shellEnabled ? extensionProblem(s) : 'ok';
  return problem === 'ok' ? 'hidden' : problem;
}

/**
 * org.gnome.shell enabled-extensions / disabled-extensions after enabling `uuid`: appended to
 * `enabled` when absent, removed from `disabled`. null for a list that does not change.
 */
export function enableExtensionLists(
  enabled: readonly string[],
  disabled: readonly string[],
  uuid: string,
): { enabled: string[] | null; disabled: string[] | null } {
  return {
    enabled: enabled.includes(uuid) ? null : [...enabled, uuid],
    disabled: disabled.includes(uuid) ? disabled.filter(u => u !== uuid) : null,
  };
}
