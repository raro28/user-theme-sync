import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type { TargetId } from '../lib/catalog.js';
import type { SettingsSnapshot, TargetSettings, Write } from '../lib/plan.js';
import { joinPath } from '../lib/paths.js';
import { modeForScheme, type Mode } from '../lib/scheme.js';
import {
  COLOR_SCHEME_KEY, DISABLED_EXTENSIONS_KEY, ENABLED_EXTENSIONS_KEY, INTERFACE_SCHEMA, SHELL_SCHEMA, TARGET_IDS, USER_THEME_SCHEMA,
  USER_THEME_UUID, settingsKey,
} from '../lib/targets.js';

/** Snapshot of this extension's target keys. */
export function readSnapshot(settings: Gio.Settings): SettingsSnapshot {
  const read = (t: TargetId): TargetSettings => ({
    enabled: settings.get_boolean(settingsKey(t, 'enabled')),
    light: settings.get_string(settingsKey(t, 'light')),
    dark: settings.get_string(settingsKey(t, 'dark')),
  });
  return Object.fromEntries(TARGET_IDS.map(t => [t, read(t)])) as Record<TargetId, TargetSettings>;
}

/** Active mode from `org.gnome.desktop.interface color-scheme`. */
export function currentMode(iface: Gio.Settings = new Gio.Settings({ schema_id: INTERFACE_SCHEMA })): Mode {
  return modeForScheme(iface.get_string(COLOR_SCHEME_KEY));
}

/**
 * Looks `id` up in the default schema source, then in the `schemas/` dir of extension `uuid`
 * under $XDG_DATA_HOME and $XDG_DATA_DIRS (`gnome-shell/extensions/<uuid>/schemas`).
 */
export function lookupSchema(id: string, uuid?: string): Gio.SettingsSchema | null {
  const def = Gio.SettingsSchemaSource.get_default();
  const found = def?.lookup(id, true) ?? null;
  if (found || uuid === undefined) return found;
  for (const data of [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()]) {
    const dir = joinPath(data, 'gnome-shell', 'extensions', uuid, 'schemas');
    if (!GLib.file_test(joinPath(dir, 'gschemas.compiled'), GLib.FileTest.EXISTS)) continue;
    try {
      const schema = Gio.SettingsSchemaSource.new_from_directory(dir, def, false).lookup(id, false);
      if (schema) return schema;
    } catch {
      // Unreadable or corrupt compiled schema: try the next dir.
    }
  }
  return null;
}

export interface UserThemesStatus {
  /** Schema `org.gnome.shell.extensions.user-theme` is installed (the shell target can be written). */
  installed: boolean;
  /** UUID is in org.gnome.shell enabled-extensions and not in disabled-extensions. */
  enabled: boolean;
}

export function userThemesStatus(): UserThemesStatus {
  const shell = new Gio.Settings({ schema_id: SHELL_SCHEMA });
  return {
    installed: lookupSchema(USER_THEME_SCHEMA, USER_THEME_UUID) !== null,
    enabled: shell.get_strv(ENABLED_EXTENSIONS_KEY).includes(USER_THEME_UUID)
      && !shell.get_strv(DISABLED_EXTENSIONS_KEY).includes(USER_THEME_UUID),
  };
}

/** Adds User Themes' UUID to org.gnome.shell enabled-extensions and removes it from disabled-extensions. */
export function enableUserThemes(): void {
  const shell = new Gio.Settings({ schema_id: SHELL_SCHEMA });
  const enabled = shell.get_strv(ENABLED_EXTENSIONS_KEY);
  if (!enabled.includes(USER_THEME_UUID)) shell.set_strv(ENABLED_EXTENSIONS_KEY, [...enabled, USER_THEME_UUID]);
  const disabled = shell.get_strv(DISABLED_EXTENSIONS_KEY);
  if (disabled.includes(USER_THEME_UUID)) shell.set_strv(DISABLED_EXTENSIONS_KEY, disabled.filter(u => u !== USER_THEME_UUID));
}

export type WriteResult = 'written' | 'unchanged' | 'no-schema';

/** Applies writes; skips a key already holding the value and a schema that is not installed. */
export function applyWrites(writes: readonly Write[]): { write: Write; result: WriteResult }[] {
  const cache = new Map<string, Gio.Settings | null>();
  const open = (id: string) => {
    if (!cache.has(id)) {
      const schema = id === USER_THEME_SCHEMA ? lookupSchema(id, USER_THEME_UUID) : lookupSchema(id);
      cache.set(id, schema ? new Gio.Settings({ settings_schema: schema }) : null);
    }
    return cache.get(id) ?? null;
  };
  return writes.map(write => {
    const s = open(write.schema);
    if (!s) return { write, result: 'no-schema' };
    if (s.get_string(write.key) === write.value) return { write, result: 'unchanged' };
    s.set_string(write.key, write.value);
    return { write, result: 'written' };
  });
}
