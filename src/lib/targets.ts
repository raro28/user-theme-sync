import type { TargetId } from './catalog.js';
import type { Mode } from './scheme.js';

export const INTERFACE_SCHEMA = 'org.gnome.desktop.interface';
export const COLOR_SCHEME_KEY = 'color-scheme';
export const SHELL_SCHEMA = 'org.gnome.shell';
export const ENABLED_EXTENSIONS_KEY = 'enabled-extensions';
export const DISABLED_EXTENSIONS_KEY = 'disabled-extensions';
export const USER_THEME_SCHEMA = 'org.gnome.shell.extensions.user-theme';
export const USER_THEME_UUID = 'user-theme@gnome-shell-extensions.gcampax.github.com';
export const PER_MONITOR_WALLPAPER_UUID = 'per-monitor-wallpaper@ekthor';
export const LIBADWAITA_ENABLED_KEY = 'libadwaita-enabled';

export const TARGET_IDS: readonly TargetId[] = ['gtk', 'icons', 'cursor', 'shell'];

export interface TargetSpec {
  /** Prefix of this extension's keys: `<prefix>-enabled`, `<prefix>-light`, `<prefix>-dark`. */
  prefix: string;
  /** Schema and key written on apply. */
  schema: string;
  key: string;
  /** '' is a choice that is written (shell: Default); otherwise '' means unset and is skipped. */
  emptyIsValue: boolean;
}

export const TARGETS: Readonly<Record<TargetId, TargetSpec>> = {
  gtk: { prefix: 'gtk-theme', schema: INTERFACE_SCHEMA, key: 'gtk-theme', emptyIsValue: false },
  icons: { prefix: 'icon-theme', schema: INTERFACE_SCHEMA, key: 'icon-theme', emptyIsValue: false },
  cursor: { prefix: 'cursor-theme', schema: INTERFACE_SCHEMA, key: 'cursor-theme', emptyIsValue: false },
  shell: { prefix: 'shell-theme', schema: USER_THEME_SCHEMA, key: 'name', emptyIsValue: true },
};

export type TargetField = 'enabled' | Mode;

/** This extension's settings key for a target field, e.g. ('gtk', 'dark') -> 'gtk-theme-dark'. */
export function settingsKey(target: TargetId, field: TargetField): string {
  return `${TARGETS[target].prefix}-${field}`;
}

/** Inverse of settingsKey; null for keys that are not a target field. */
export function parseSettingsKey(key: string): { target: TargetId; field: TargetField } | null {
  for (const target of TARGET_IDS) {
    for (const field of ['enabled', 'light', 'dark'] as const) {
      if (settingsKey(target, field) === key) return { target, field };
    }
  }
  return null;
}
