// Standalone gjs host for the preferences page: runs src/ui/page.ts in an Adw.ApplicationWindow
// without installing the extension. Settings use an in-memory backend over the schema compiled
// into dist/schemas, so nothing is written to dconf. Catalog and status are fakes; the header bar
// switches layout variant and the menu flips fake status. Run via `npm run prefs:host`.
//
// Flags: --variant=a|b  --style=light|dark  --user-themes=on|off|missing  --libadwaita=on|off
//        --conflict=on|off (user-owned ~/.config/gtk-4.0/gtk.css)  --size=WxH
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import { buildPage } from '../ui/page.js';
import type { Variant } from '../ui/types.js';
import { fakeCatalog } from './fakeCatalog.js';
import { FakeStatus } from './fakeStatus.js';

// GJS sets import.meta.url on ES modules; lib ES2022 does not declare it.
declare global {
  interface ImportMeta {
    url: string;
  }
}

const SCHEMA_ID = 'org.gnome.shell.extensions.user-theme-sync';
const LIBADWAITA_KEY = 'libadwaita-enabled';
const VARIANT_TITLE: Record<Variant, string> = { a: 'Variant A: side by side', b: 'Variant B: per mode' };

const flags = new Map(ARGV.map((a) => a.replace(/^--/, '').split('=') as [string, string]));
const variant: Variant = flags.get('variant') === 'b' ? 'b' : 'a';
const [width, height] = (flags.get('size') ?? '640x820').split('x').map(Number);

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
];
for (const [key, value] of SEED) {
  if (typeof value === 'boolean') settings.set_boolean(key, value);
  else settings.set_string(key, value);
}

// The schema key once feat/backend's schema is built into dist/; a stand-in action until then.
const libadwaitaOn = flags.get('libadwaita') === 'on';
let libadwaitaEnabled: Gio.Action;
if (schema.has_key(LIBADWAITA_KEY)) {
  settings.set_boolean(LIBADWAITA_KEY, libadwaitaOn);
  libadwaitaEnabled = settings.create_action(LIBADWAITA_KEY);
} else {
  libadwaitaEnabled = Gio.SimpleAction.new_stateful(LIBADWAITA_KEY, null, GLib.Variant.new_boolean(libadwaitaOn));
}

const userThemes = flags.get('user-themes') ?? 'on';
const status = new FakeStatus(
  {
    mode: flags.get('style') === 'dark' ? 'dark' : 'light',
    userThemes: { installed: userThemes !== 'missing', enabled: userThemes === 'on' },
    userGtkCss: flags.get('conflict') === 'on',
  },
  settings,
  fakeCatalog,
  libadwaitaEnabled,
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

const app = new Adw.Application({ flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  applyStyle();
  const window = new Adw.ApplicationWindow({
    application: app,
    title: 'User Theme Sync (prefs host)',
    default_width: width,
    default_height: height,
  });
  const env = () => status.current;
  window.add_action(boolAction('dark', () => env().mode === 'dark', (v) => {
    status.update({ mode: v ? 'dark' : 'light' });
    applyStyle();
  }));
  window.add_action(boolAction('user-themes-installed', () => env().userThemes.installed, (v) =>
    status.update({ userThemes: { installed: v, enabled: v && env().userThemes.enabled } })));
  window.add_action(boolAction('user-themes-enabled', () => env().userThemes.enabled, (v) =>
    status.update({ userThemes: { installed: v || env().userThemes.installed, enabled: v } })));
  window.add_action(boolAction('user-gtk-css', () => env().userGtkCss, (v) => status.update({ userGtkCss: v })));

  const stack = new Gtk.Stack({ transition_type: Gtk.StackTransitionType.CROSSFADE });
  for (const v of ['a', 'b'] as Variant[]) {
    stack.add_named(buildPage(settings, fakeCatalog, status, { variant: v, libadwaitaEnabled }), v);
  }
  stack.visible_child_name = variant;

  const title = new Adw.WindowTitle({ title: 'User Theme Sync', subtitle: VARIANT_TITLE[variant] });
  const variants = new Adw.ToggleGroup({ tooltip_text: 'Layout variant' });
  variants.add(new Adw.Toggle({ name: 'a', label: 'A', tooltip: VARIANT_TITLE.a }));
  variants.add(new Adw.Toggle({ name: 'b', label: 'B', tooltip: VARIANT_TITLE.b }));
  variants.active_name = variant;
  variants.connect('notify::active-name', () => {
    const v = variants.active_name as Variant;
    stack.visible_child_name = v;
    title.subtitle = VARIANT_TITLE[v];
  });

  const menu = new Gio.Menu();
  menu.append('Dark style (system)', 'win.dark');
  menu.append('User Themes installed', 'win.user-themes-installed');
  menu.append('User Themes enabled', 'win.user-themes-enabled');
  menu.append('User-owned ~/.config/gtk-4.0/gtk.css', 'win.user-gtk-css');
  const mockMenu = new Gtk.MenuButton({
    icon_name: 'applications-engineering-symbolic',
    tooltip_text: 'Fake status',
    menu_model: menu,
  });

  const header = new Adw.HeaderBar({ title_widget: title });
  header.pack_start(variants);
  header.pack_end(mockMenu);

  const toasts = new Adw.ToastOverlay({ child: stack });
  status.notify = (message) => toasts.add_toast(new Adw.Toast({ title: message, timeout: 2 }));

  const view = new Adw.ToolbarView({ content: toasts });
  view.add_top_bar(header);
  window.content = view;
  window.present();
});
app.run([]);
