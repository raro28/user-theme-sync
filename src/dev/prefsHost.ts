// Standalone gjs host for the preferences page: runs a layout of src/ui/layouts.ts in an
// Adw.ApplicationWindow without installing the extension. Settings use an in-memory backend over
// the schema compiled into dist/schemas, so nothing is written to dconf. Catalog and status are
// fakes; the header-bar menus switch the layout (a new window at its default size) and flip fake
// status. Run via `npm run prefs:host`.
//
// Flags: --layout=current|a|b|c  --size=WxH (first window; default: the layout's)
//        --style=light|dark  --user-themes=on|off|missing|failed  --libadwaita=on|off
//        --conflict=on|off (user-owned ~/.config/gtk-4.0/gtk.css)  --error=on|off (override record not
//        writable)  --pmw=on|off|missing|failed (Per-Monitor Wallpaper)  --mural=on|off
//        --mural-launch=ok|fail  --settings=on|off  --settings-launch=ok|fail (GNOME Settings)
//        --night-light=off|auto|manual|missing (Night Light's schedule keys)
// The wallpaper editor is Mural's and real: it reads and writes
// $XDG_CONFIG_HOME/per-monitor-wallpaper/config.json (GLib.get_user_config_dir()).
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import { SignalConnections } from '../adapters/signals.js';
import type { ExtensionStatus } from '../lib/extensions.js';
import { NIGHT_LIGHT_ENABLED_KEY, NIGHT_LIGHT_SCHEMA, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY } from '../lib/nightLight.js';
import { LIBADWAITA_ENABLED_KEY } from '../lib/targets.js';
import { buildLayout, LAYOUT_TITLE, LAYOUTS, type LayoutName } from '../ui/layouts.js';
import type { PrefsStatus } from '../ui/types.js';
import { fakeCatalog } from './fakeCatalog.js';
import { FakeStatus } from './fakeStatus.js';

// GJS sets import.meta.url on ES modules; lib ES2022 does not declare it.
declare global {
  interface ImportMeta {
    url: string;
  }
}

const SCHEMA_ID = 'org.gnome.shell.extensions.user-theme-sync';

const flags = new Map(ARGV.map((a) => a.replace(/^--/, '').split('=') as [string, string]));
const size = flags.get('size')?.split('x').map(Number) as [number, number] | undefined;
const isLayout = (name: unknown): name is LayoutName => (LAYOUTS as readonly unknown[]).includes(name);
const startLayout = flags.get('layout');
if (startLayout !== undefined && !isLayout(startLayout)) throw new Error(`--layout: one of ${LAYOUTS.join(', ')}`);

const [hostFile] = GLib.filename_from_uri(import.meta.url);
const schemaDir = GLib.build_filenamev([GLib.path_get_dirname(hostFile), '..', 'dist', 'schemas']);
const source = Gio.SettingsSchemaSource.new_from_directory(
  schemaDir,
  Gio.SettingsSchemaSource.get_default(),
  false,
);
const schema = source.lookup(SCHEMA_ID, false);
if (!schema) throw new Error(`schema ${SCHEMA_ID} not found in ${schemaDir}; run npm run build`);
const settings = new Gio.Settings({ settings_schema: schema, backend: Gio.memory_settings_backend_new() });

// Realistic starting values; the memory backend forgets them on exit.
const SEED: [string, boolean | string][] = [
  ['gtk-theme-enabled', true], ['gtk-theme-light', 'adw-gtk3'], ['gtk-theme-dark', 'Orchis-Dark'],
  ['icon-theme-enabled', true], ['icon-theme-light', 'Papirus-Light'], ['icon-theme-dark', 'Papirus-Dark'],
  ['cursor-theme-enabled', false], ['cursor-theme-light', 'Adwaita'], ['cursor-theme-dark', 'Bibata-Modern-Ice'],
  ['shell-theme-enabled', true], ['shell-theme-light', ''], ['shell-theme-dark', 'Orchis'],
  [LIBADWAITA_ENABLED_KEY, flags.get('libadwaita') === 'on'],
];
for (const [key, value] of SEED) {
  if (typeof value === 'boolean') settings.set_boolean(key, value);
  else settings.set_string(key, value);
}

const libadwaitaEnabled = settings.create_action(LIBADWAITA_ENABLED_KEY);

/** Night Light's settings over a memory backend (the host's schema); null for --night-light=missing. */
function fakeNightLight(): Gio.Settings | null {
  const mode = flags.get('night-light') ?? 'auto';
  const nlSchema = mode === 'missing' ? null : Gio.SettingsSchemaSource.get_default()?.lookup(NIGHT_LIGHT_SCHEMA, true);
  if (!nlSchema) return null;
  const nl = new Gio.Settings({ settings_schema: nlSchema, backend: Gio.memory_settings_backend_new() });
  nl.set_boolean(NIGHT_LIGHT_ENABLED_KEY, mode !== 'off');
  nl.set_boolean(SCHEDULE_AUTOMATIC_KEY, mode !== 'manual');
  nl.set_double(SCHEDULE_FROM_KEY, 21.5);
  nl.set_double(SCHEDULE_TO_KEY, 5.75);
  return nl;
}
const nightLight = fakeNightLight();

/** --user-themes / --pmw value as a fake extension status. */
function extensionFlag(value = 'on'): ExtensionStatus {
  return {
    installed: value !== 'missing',
    enabled: value === 'on' || value === 'failed',
    state: value === 'on' ? 'active' : value === 'failed' ? 'failed' : 'inactive',
  };
}

const status = new FakeStatus(
  {
    mode: flags.get('style') === 'dark' ? 'dark' : 'light',
    userThemes: extensionFlag(flags.get('user-themes')),
    perMonitorWallpaper: extensionFlag(flags.get('pmw')),
    userGtkCss: flags.get('conflict') === 'on',
    recordUnwritable: flags.get('error') === 'on',
    muralInstalled: flags.get('mural') !== 'off',
    muralLaunchFails: flags.get('mural-launch') === 'fail',
    controlCenterInstalled: flags.get('settings') !== 'off',
    controlCenterLaunchFails: flags.get('settings-launch') === 'fail',
  },
  settings,
  fakeCatalog,
);

// StyleManager needs Gtk initialized: call only after the application starts.
const applyStyle = () => {
  Adw.StyleManager.get_default().color_scheme = status.current.mode === 'dark' ? Adw.ColorScheme.FORCE_DARK : Adw.ColorScheme.FORCE_LIGHT;
};

/**
 * `status` for one window: its own subscribers, dropped by `release` when the window closes (as
 * `LiveStatus.destroy()` does in prefs), so a closed layout's widgets stop updating.
 */
function windowStatus(): { scoped: PrefsStatus; release: () => void } {
  let listeners: (() => void)[] = [];
  status.subscribe(() => {
    for (const l of listeners) l();
  });
  return {
    scoped: {
      snapshot: () => status.snapshot(),
      subscribe: (onChange) => listeners.push(onChange),
      enableUserThemes: () => status.enableUserThemes(),
      openMural: (context) => status.openMural(context),
      openNightLightSettings: (context) => status.openNightLightSettings(context),
    },
    release: () => {
      listeners = [];
    },
  };
}

/** Stateful boolean window action mirroring `get()`; toggling calls `set()`. */
function boolAction(scoped: PrefsStatus, name: string, get: () => boolean, set: (v: boolean) => void): Gio.SimpleAction {
  const action = Gio.SimpleAction.new_stateful(name, null, GLib.Variant.new_boolean(get()));
  action.connect('change-state', (_a, value) => {
    if (value) set(value.get_boolean());
  });
  scoped.subscribe(() => {
    if (action.state?.get_boolean() !== get()) action.set_state(GLib.Variant.new_boolean(get()));
  });
  return action;
}

function addStatusActions(window: Adw.ApplicationWindow, scoped: PrefsStatus): void {
  const env = () => status.current;
  window.add_action(boolAction(scoped, 'dark', () => env().mode === 'dark', (v) => {
    status.update({ mode: v ? 'dark' : 'light' });
    applyStyle();
  }));
  for (const [prefix, field] of [['user-themes', 'userThemes'], ['pmw', 'perMonitorWallpaper']] as const) {
    window.add_action(boolAction(scoped, `${prefix}-installed`, () => env()[field].installed, (v) => {
      const enabled = v && env()[field].enabled;
      status.update({ [field]: { installed: v, enabled, state: enabled ? 'active' : 'inactive' } });
    }));
    window.add_action(boolAction(scoped, `${prefix}-enabled`, () => env()[field].enabled, (v) =>
      status.update({ [field]: { installed: v || env()[field].installed, enabled: v, state: v ? 'active' : 'inactive' } })));
    window.add_action(boolAction(scoped, `${prefix}-failed`, () => env()[field].state === 'failed', (v) => {
      const s = env()[field];
      status.update({ [field]: { ...s, state: v ? 'failed' : s.enabled ? 'active' : 'inactive' } });
    }));
  }
  window.add_action(boolAction(scoped, 'user-gtk-css', () => env().userGtkCss, (v) => status.update({ userGtkCss: v })));
  window.add_action(boolAction(scoped, 'record-unwritable', () => env().recordUnwritable, (v) => status.update({ recordUnwritable: v })));
  window.add_action(boolAction(scoped, 'mural-installed', () => env().muralInstalled, (v) => status.update({ muralInstalled: v })));
  window.add_action(boolAction(scoped, 'settings-installed', () => env().controlCenterInstalled, (v) => status.update({ controlCenterInstalled: v })));
  window.add_action(boolAction(scoped, 'settings-launch-fails', () => env().controlCenterLaunchFails, (v) => status.update({ controlCenterLaunchFails: v })));
  window.add_action(boolAction(scoped, 'mural-launch-fails', () => env().muralLaunchFails, (v) => status.update({ muralLaunchFails: v })));
}

function statusMenu(): Gtk.MenuButton {
  const menu = new Gio.Menu();
  menu.append('Dark style (system)', 'win.dark');
  menu.append('User Themes installed', 'win.user-themes-installed');
  menu.append('User Themes enabled', 'win.user-themes-enabled');
  menu.append('User Themes failed to load', 'win.user-themes-failed');
  menu.append('User-owned ~/.config/gtk-4.0/gtk.css', 'win.user-gtk-css');
  menu.append('Override record not writable', 'win.record-unwritable');
  menu.append('Per-Monitor Wallpaper installed', 'win.pmw-installed');
  menu.append('Per-Monitor Wallpaper enabled', 'win.pmw-enabled');
  menu.append('Per-Monitor Wallpaper failed to load', 'win.pmw-failed');
  menu.append('Mural installed', 'win.mural-installed');
  menu.append('Mural launch fails', 'win.mural-launch-fails');
  menu.append('GNOME Settings installed', 'win.settings-installed');
  menu.append('GNOME Settings launch fails', 'win.settings-launch-fails');
  return new Gtk.MenuButton({ icon_name: 'applications-engineering-symbolic', tooltip_text: 'Fake status', menu_model: menu });
}

function layoutMenu(): Gtk.MenuButton {
  const menu = new Gio.Menu();
  for (const name of LAYOUTS) menu.append(LAYOUT_TITLE[name], `app.layout::${name}`);
  return new Gtk.MenuButton({ icon_name: 'view-dual-symbolic', tooltip_text: 'Layout', menu_model: menu });
}

const app = new Adw.Application({ flags: Gio.ApplicationFlags.NON_UNIQUE });

/** A window with `layout` at `initialSize`, else the layout's default size. */
function openWindow(layout: LayoutName, initialSize?: [number, number]): void {
  const { scoped, release } = windowStatus();
  const signals = new SignalConnections();
  const view = buildLayout(layout, { settings, catalog: fakeCatalog, status: scoped, libadwaitaEnabled, nightLight, signals });
  const [width, height] = initialSize ?? [view.width, view.height];
  const window = new Adw.ApplicationWindow({
    application: app,
    title: `User Theme Sync (prefs host, ${LAYOUT_TITLE[layout]})`,
    default_width: width,
    default_height: height,
  });
  addStatusActions(window, scoped);
  view.header.pack_start(layoutMenu());
  view.header.pack_end(statusMenu());
  const toasts = new Adw.ToastOverlay({ child: view.content });
  status.notify = (message) => toasts.add_toast(new Adw.Toast({ title: message, timeout: 2 }));
  window.content = toasts;
  window.connect('close-request', () => {
    signals.disconnectAll();
    release();
    return false;
  });
  window.present();
}

app.connect('activate', () => {
  applyStyle();
  // Picking a layout opens a new window at its default size and closes the current one.
  const layout = Gio.SimpleAction.new_stateful('layout', new GLib.VariantType('s'), GLib.Variant.new_string(startLayout ?? 'current'));
  layout.connect('change-state', (action, value) => {
    const [name] = value?.get_string() ?? [];
    if (!isLayout(name) || name === action.state?.get_string()[0]) return;
    action.set_state(GLib.Variant.new_string(name));
    const old = app.active_window;
    openWindow(name);
    old?.close();
  });
  app.add_action(layout);
  openWindow(startLayout ?? 'current', size);
});
app.run([]);
