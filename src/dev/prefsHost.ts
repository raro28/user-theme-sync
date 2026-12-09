// Standalone gjs host for the preferences: addPages (src/ui/page.ts) in an Adw.PreferencesWindow
// without installing the extension. Settings use an in-memory backend over the schema compiled
// into dist/schemas, so nothing is written to dconf. Catalog and status are fakes; the header-bar
// menu flips fake status. Run via `npm run prefs:host`.
//
// Flags: --style=light|dark  --user-themes=on|off|missing|failed  --libadwaita=on|off
//        --conflict=on|off (user-owned ~/.config/gtk-4.0/gtk.css)  --error=on|off (override record not
//        writable)  --pmw=on|off|missing|failed (Per-Monitor Wallpaper)  --mural=on|off
//        --mural-launch=ok|fail  --settings=on|off  --settings-launch=ok|fail (GNOME Settings)
//        --night-light=off|auto|manual|missing (Night Light's schedule keys)  --size=WxH (default 680x860)
// The wallpaper editor is Mural's and real: it reads and writes
// $XDG_CONFIG_HOME/per-monitor-wallpaper/config.json (GLib.get_user_config_dir()).
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import type { ExtensionStatus } from '../lib/extensions.js';
import { NIGHT_LIGHT_ENABLED_KEY, NIGHT_LIGHT_SCHEMA, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY } from '../lib/nightLight.js';
import { LIBADWAITA_ENABLED_KEY } from '../lib/targets.js';
import { addPages } from '../ui/page.js';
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

/** Stateful boolean window action mirroring `get()`; toggling calls `set()`. */
function boolAction(name: string, get: () => boolean, set: (v: boolean) => void): Gio.SimpleAction {
  const action = Gio.SimpleAction.new_stateful(name, null, GLib.Variant.new_boolean(get()));
  action.connect('change-state', (_a, value) => {
    if (value) set(value.get_boolean());
  });
  status.subscribe(() => {
    if (action.state?.get_boolean() !== get()) action.set_state(GLib.Variant.new_boolean(get()));
  });
  return action;
}

function firstHeaderBar(w: Gtk.Widget): Adw.HeaderBar | null {
  if (w instanceof Adw.HeaderBar) return w;
  for (let c = w.get_first_child(); c; c = c.get_next_sibling()) {
    const found = firstHeaderBar(c);
    if (found) return found;
  }
  return null;
}

const app = new Adw.Application({ flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  applyStyle();
  // The window gnome-extensions prefs passes to src/prefs.ts.
  const window = new Adw.PreferencesWindow({ application: app, title: 'User Theme Sync (prefs host)', search_enabled: false });
  addPages(window, settings, fakeCatalog, status, nightLight, () => status.destroy());
  if (size) window.set_default_size(size[0], size[1]);
  status.notify = (message) => window.add_toast(new Adw.Toast({ title: message, timeout: 2 }));

  const actions = new Gio.SimpleActionGroup();
  window.insert_action_group('win', actions);
  const env = () => status.current;
  actions.add_action(boolAction('dark', () => env().mode === 'dark', (v) => {
    status.update({ mode: v ? 'dark' : 'light' });
    applyStyle();
  }));
  for (const [prefix, field] of [['user-themes', 'userThemes'], ['pmw', 'perMonitorWallpaper']] as const) {
    actions.add_action(boolAction(`${prefix}-installed`, () => env()[field].installed, (v) => {
      const enabled = v && env()[field].enabled;
      status.update({ [field]: { installed: v, enabled, state: enabled ? 'active' : 'inactive' } });
    }));
    actions.add_action(boolAction(`${prefix}-enabled`, () => env()[field].enabled, (v) =>
      status.update({ [field]: { installed: v || env()[field].installed, enabled: v, state: v ? 'active' : 'inactive' } })));
    actions.add_action(boolAction(`${prefix}-failed`, () => env()[field].state === 'failed', (v) => {
      const s = env()[field];
      status.update({ [field]: { ...s, state: v ? 'failed' : s.enabled ? 'active' : 'inactive' } });
    }));
  }
  actions.add_action(boolAction('user-gtk-css', () => env().userGtkCss, (v) => status.update({ userGtkCss: v })));
  actions.add_action(boolAction('record-unwritable', () => env().recordUnwritable, (v) => status.update({ recordUnwritable: v })));
  actions.add_action(boolAction('mural-installed', () => env().muralInstalled, (v) => status.update({ muralInstalled: v })));
  actions.add_action(boolAction('settings-installed', () => env().controlCenterInstalled, (v) => status.update({ controlCenterInstalled: v })));
  actions.add_action(boolAction('settings-launch-fails', () => env().controlCenterLaunchFails, (v) => status.update({ controlCenterLaunchFails: v })));
  actions.add_action(boolAction('mural-launch-fails', () => env().muralLaunchFails, (v) => status.update({ muralLaunchFails: v })));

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
  const mockMenu = new Gtk.MenuButton({
    icon_name: 'applications-engineering-symbolic',
    tooltip_text: 'Fake status',
    menu_model: menu,
  });

  // Dev only: the menu goes into the window's own header bar (its first Adw.HeaderBar).
  firstHeaderBar(window)?.pack_end(mockMenu);
  window.present();
});
app.run([]);
