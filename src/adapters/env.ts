import GLib from 'gi://GLib';
import { iconRoots, joinPath, themeRoots, type DataDirs } from '../lib/paths.js';
import type { Mode } from '../lib/scheme.js';

export function dataDirs(): DataDirs {
  return { home: GLib.get_home_dir(), userDataDir: GLib.get_user_data_dir(), systemDataDirs: GLib.get_system_data_dirs() };
}

export function currentThemeRoots(): string[] {
  return themeRoots(dataDirs());
}

export function currentIconRoots(): string[] {
  return iconRoots(dataDirs());
}

/** $XDG_CONFIG_HOME/gtk-4.0, the dir GTK4 reads the user gtk.css from. */
export function gtk4ConfigDir(): string {
  return joinPath(GLib.get_user_config_dir(), 'gtk-4.0');
}

/** $XDG_STATE_HOME/user-theme-sync: the libadwaita override's record and per-mode files. */
export function libadwaitaStateDir(): string {
  return joinPath(GLib.get_user_state_dir(), 'user-theme-sync');
}

/** The record of what this extension left in $XDG_CONFIG_HOME/gtk-4.0 (the name dates from 0.2.0's links). */
export function libadwaitaRecordPath(): string {
  return joinPath(libadwaitaStateDir(), 'libadwaita-links.json');
}

/** The per-mode file the user gtk.css imports for `mode`. */
export function libadwaitaModeCssPath(mode: Mode): string {
  return joinPath(libadwaitaStateDir(), `${mode}.css`);
}
