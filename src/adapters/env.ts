import GLib from 'gi://GLib';
import { iconRoots, joinPath, themeRoots, type DataDirs } from '../lib/paths.js';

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

/** $XDG_STATE_HOME/user-theme-sync/libadwaita-links.json: the links this extension wrote. */
export function libadwaitaStatePath(): string {
  return joinPath(GLib.get_user_state_dir(), 'user-theme-sync', 'libadwaita-links.json');
}
