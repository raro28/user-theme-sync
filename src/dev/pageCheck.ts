// Checks of src/ui/page.ts (addPages into an Adw.PreferencesWindow) under gjs with the fake catalog
// and status: the two pages and default size, no writes while building (the wallpaper config dir
// is created, empty), each page's Light/Dark toggle drives the other, the theme groups and the
// embedded WallpaperEditor before and after forced GC (ModeView lifetime), the Open Mural row
// (launch context, error toast), the Per-Monitor
// Wallpaper description and hint, rows for values not in the catalog, the
// libadwaita group rows per override status, and the User Themes banner. Run via `npm run check:gjs`
// (scripts/gjs-check.sh: private broadway display). usage: page-check.js <schema dir>
import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';
import { WallpaperEditor } from 'mural';
import { notInstalledName } from '../lib/choices.js';
import type { UserThemesStatus } from '../lib/extensions.js';
import { NIGHT_LIGHT_ENABLED_KEY, NIGHT_LIGHT_SCHEMA, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY } from '../lib/nightLight.js';
import { LIBADWAITA_ENABLED_KEY } from '../lib/targets.js';
import { addPages } from '../ui/page.js';
import { fakeCatalog } from './fakeCatalog.js';
import { FakeStatus } from './fakeStatus.js';

const SCHEMA_ID = 'org.gnome.shell.extensions.user-theme-sync';
const source = Gio.SettingsSchemaSource.new_from_directory(ARGV[0], Gio.SettingsSchemaSource.get_default(), false);
const schema = source.lookup(SCHEMA_ID, false);
if (!schema) throw new Error(`schema ${SCHEMA_ID} not found in ${ARGV[0]}`);
const settings = new Gio.Settings({ settings_schema: schema, backend: Gio.memory_settings_backend_new() });
settings.set_boolean('shell-theme-enabled', true);
settings.set_string('icon-theme-light', 'NotInstalledIcons');
settings.set_string('shell-theme-dark', 'MissingShell');
settings.set_string('gtk-theme-dark', 'Orchis-Dark');
// Night Light's settings: the host's schema over a memory backend.
const nlSchema = Gio.SettingsSchemaSource.get_default()?.lookup(NIGHT_LIGHT_SCHEMA, true);
if (!nlSchema) throw new Error(`schema ${NIGHT_LIGHT_SCHEMA} not installed`);
const nightLight = new Gio.Settings({ settings_schema: nlSchema, backend: Gio.memory_settings_backend_new() });
nightLight.set_boolean(NIGHT_LIGHT_ENABLED_KEY, true);
nightLight.set_boolean(SCHEDULE_AUTOMATIC_KEY, true);
nightLight.set_double(SCHEDULE_FROM_KEY, 21.5);
nightLight.set_double(SCHEDULE_TO_KEY, 5.75);
const nlWrites: string[] = [];
nightLight.connect('changed', (_s, key) => nlWrites.push(key));
const writes: string[] = [];
settings.connect('changed', (_s, key) => writes.push(`${key}=${String(settings.get_value(key).unpack())}`));

let failed = 0;
function check(name: string, got: unknown, want: unknown): void {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  print(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`);
}

Adw.init();
const ut = (p: Partial<UserThemesStatus>): UserThemesStatus => ({ installed: true, enabled: true, state: 'active', ...p });
const status = new FakeStatus({
  mode: 'dark', userThemes: ut({}), perMonitorWallpaper: ut({}), userGtkCss: false, recordUnwritable: false,
  muralInstalled: true, muralLaunchFails: false, controlCenterInstalled: true, controlCenterLaunchFails: false,
}, settings, fakeCatalog);
// The editor's ConfigStore creates the config dir (gjs-check.sh: XDG_CONFIG_HOME in a temp dir).
const wallpaperDir = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_config_dir(), 'per-monitor-wallpaper']));
const dirState = () => (wallpaperDir.query_exists(null) ? [...wallpaperDir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null)].map((i) => i.get_name()) : 'absent');
check('wallpaper config dir before building', dirState(), 'absent');
const win = new Adw.PreferencesWindow();
// Toasts go to the nearest Adw.ToastOverlay: the window's own.
addPages(win, settings, fakeCatalog, status, nightLight, () => status.destroy());
check('writes while building', [writes, nlWrites], [[], []]);
check('wallpaper config dir after building: created, empty', dirState(), []);

function walk(w: Gtk.Widget, out: Gtk.Widget[] = []): Gtk.Widget[] {
  out.push(w);
  for (let c = w.get_first_child(); c; c = c.get_next_sibling()) walk(c, out);
  return out;
}
// One toggle group per page (the editor's own is hidden): the Style page's, then the Wallpaper page's.
const [toggles, wallpaperToggles] = walk(win).filter((w) => w instanceof Adw.ToggleGroup && w.get_ancestor(WallpaperEditor.$gtype) === null) as Adw.ToggleGroup[];
const pages = walk(win).filter((w) => w instanceof Adw.PreferencesPage && Boolean(w.name)) as Adw.PreferencesPage[];
const stylePage = pages[0];
const pageOf = (w: Gtk.Widget) => (w.get_ancestor(Adw.PreferencesPage.$gtype) as Adw.PreferencesPage).name;
check('pages, default size', [pages.map((p) => [p.name, p.title]), win.default_width, win.default_height],
  [[['style', 'Style'], ['wallpaper', 'Wallpaper']], 680, 860]);
check('a toggle group on each page', [pageOf(toggles), pageOf(wallpaperToggles)], ['style', 'wallpaper']);
const themeGroups = walk(win).filter((w) => w instanceof Adw.PreferencesGroup && w.title === 'Themes');
const combos = walk(win).filter((w) => w instanceof Adw.ComboRow) as Adw.ComboRow[];
const row = (mode: 0 | 1, title: string) => combos.filter((c) => c.title === title)[mode];
const selected = (c: Adw.ComboRow) => (c.selected_item as Gtk.StringObject | null)?.string ?? null;
const viewed = () => ({ toggle: toggles.active_name, groups: themeGroups.map((g) => g.visible), editor: editor().mode });
// Looked up on each call, so the check holds no JS reference to the editor across GC.
function editor(): WallpaperEditor {
  return walk(win).find((w) => w instanceof WallpaperEditor) as WallpaperEditor;
}

check('start', viewed(), { toggle: 'dark', groups: [false, true], editor: 'dark' });
toggles.active_name = 'light';
check('light before GC', viewed(), { toggle: 'light', groups: [true, false], editor: 'light' });
toggles.active_name = 'dark';
for (let i = 0; i < 5; i++) System.gc();
while (GLib.MainContext.default().iteration(false));
for (let i = 0; i < 5; i++) System.gc();
toggles.active_name = 'light';
check('light after GC', viewed(), { toggle: 'light', groups: [true, false], editor: 'light' });
toggles.active_name = 'dark';
check('dark after GC', viewed(), { toggle: 'dark', groups: [false, true], editor: 'dark' });
wallpaperToggles.active_name = 'light';
check('Wallpaper page toggle light: Style toggle, groups, editor', viewed(), { toggle: 'light', groups: [true, false], editor: 'light' });
wallpaperToggles.active_name = 'dark';
check('Wallpaper page toggle dark, Style toggle follows', [viewed(), toggles.active_name], [{ toggle: 'dark', groups: [false, true], editor: 'dark' }, 'dark']);
toggles.active_name = 'light';
check('Style page toggle light, Wallpaper toggle follows', wallpaperToggles.active_name, 'light');
toggles.active_name = 'dark';

const muralRow = () => walk(win).find((w) => w instanceof Adw.ButtonRow && w.title === 'Open Mural') as Adw.ButtonRow;
check('Open Mural: installed', muralRow().get_parent()?.visible, true);
status.update({ muralInstalled: false });
check('Open Mural: not installed', muralRow().get_parent()?.visible, false);
status.update({ muralInstalled: true });
const labels = () => walk(win).filter((w) => w instanceof Gtk.Label).map((l) => (l as Gtk.Label).label);
muralRow().emit('activated');
check('Open Mural: launch context', status.launchContext instanceof Gdk.AppLaunchContext, true);
check('Open Mural: no toast', labels().filter((l) => l.startsWith('Cannot open Mural')), []);
status.update({ muralLaunchFails: true });
muralRow().emit('activated');
while (GLib.MainContext.default().iteration(false));
check('Open Mural: launch error toast', labels().filter((l) => l.startsWith('Cannot open Mural')), ['Cannot open Mural: Fake: launch failed']);
status.update({ muralLaunchFails: false });

const wallpaper = walk(win).find((w) => w instanceof Adw.PreferencesGroup && w.title === 'Wallpaper') as Adw.PreferencesGroup;
const hint = walk(wallpaper).find((w) => w instanceof Adw.ActionRow && w.has_css_class('warning')) as Adw.ActionRow;
const wallpaperState = () => [wallpaper.description, hint.get_parent()?.visible ? hint.title : 'hidden'];
check('wallpaper: Per-Monitor Wallpaper active', wallpaperState(), ['Applied by Per-Monitor Wallpaper while the system style is dark.', 'hidden']);
for (const [name, pmw, title] of [
  ['not installed', ut({ installed: false, enabled: false, state: 'unknown' }), 'Per-Monitor Wallpaper is not installed'],
  ['disabled', ut({ enabled: false, state: 'inactive' }), 'Per-Monitor Wallpaper is not enabled'],
  ['failed', ut({ state: 'failed' }), 'Per-Monitor Wallpaper failed to load'],
  ['not running', ut({ state: 'inactive' }), 'Per-Monitor Wallpaper is enabled but not running'],
] as const) {
  status.update({ perMonitorWallpaper: pmw });
  check(`wallpaper: Per-Monitor Wallpaper ${name}`, wallpaperState(), ['Wallpapers for the dark style.', title]);
}
toggles.active_name = 'light';
check('wallpaper: not installed, light', wallpaper.description, 'Wallpapers for the light style.');
status.update({ perMonitorWallpaper: ut({}) });
check('wallpaper: active again, light', wallpaperState(), ['Applied by Per-Monitor Wallpaper while the system style is light.', 'hidden']);
toggles.active_name = 'dark';

const icons = row(0, 'Icons');
const nIcons = fakeCatalog.list('icons').length;
check('light Icons, key not in catalog', [selected(icons), icons.model?.get_n_items()], [notInstalledName('NotInstalledIcons'), nIcons + 2]);
check('dark Shell, key not in catalog', selected(row(1, 'Shell')), notInstalledName('MissingShell'));
check('light Cursor, empty key', selected(row(0, 'Cursor')), 'Don’t change');
check('light Shell, empty key', selected(row(0, 'Shell')), 'Default');
check('writes after building and toggling', writes, []);

icons.selected = 0;
check('pick Don’t change: writes', writes.splice(0), ['icon-theme-light=']);
check('pick Don’t change: row', [selected(icons), icons.model?.get_n_items()], ['Don’t change', nIcons + 1]);
settings.set_string('icon-theme-light', 'StillNotInstalled');
check('external unknown value: writes', writes.splice(0), ['icon-theme-light=StillNotInstalled']);
check('external unknown value: row', [selected(icons), icons.model?.get_n_items()], [notInstalledName('StillNotInstalled'), nIcons + 2]);
settings.set_string('icon-theme-light', 'Papirus');
check('external known value: writes', writes.splice(0), ['icon-theme-light=Papirus']);
check('external known value: row', [selected(icons), icons.model?.get_n_items()], ['Papirus', nIcons + 1]);
icons.selected = 1;
check('pick Adwaita: writes', writes.splice(0), ['icon-theme-light=Adwaita']);

const adw = walk(win).find((w) => w instanceof Adw.PreferencesGroup && w.title === 'libadwaita apps') as Adw.PreferencesGroup;
const adwRows = () => walk(adw).filter((w) => w instanceof Adw.ActionRow && !(w instanceof Adw.SwitchRow) && w.visible)
  .map((r) => [(r as Adw.ActionRow).title, (r as Adw.ActionRow).subtitle]);
const adwSwitch = walk(adw).find((w) => w instanceof Adw.SwitchRow) as Adw.SwitchRow;
check('libadwaita: switch subtitle', adwSwitch.subtitle, 'Uses each mode’s Legacy apps theme, also while the Legacy apps switch is off. '
  + 'Apps opened after turning this on follow each style switch; a theme change reaches them at their next switch to that style.');
check('libadwaita: disabled, dark', adwRows(), [['Orchis-Dark', 'Dark style · Active']]);
settings.set_boolean(LIBADWAITA_ENABLED_KEY, true);
check('libadwaita: active, dark', adwRows(), [['Orchis-Dark', 'Dark style · Active']]);
status.update({ userGtkCss: true });
check('libadwaita: conflict', adwRows(), [
  ['File in ~/.config/gtk-4.0 not made by this extension', '~/.config/gtk-4.0/gtk.css. Left as it is; move it away to let this extension write it.'],
  ['Orchis-Dark', 'Dark style · Active']]);
status.update({ userGtkCss: false, recordUnwritable: true });
check('libadwaita: error', adwRows(), [
  ['The libadwaita styles cannot be updated', 'cannot write the record: ~/.local/state/user-theme-sync is not a directory'],
  ['Orchis-Dark', 'Dark style · Active']]);
status.update({ recordUnwritable: false });
toggles.active_name = 'light';
check('libadwaita: light row, no theme chosen', adwRows(), [['No theme chosen', 'Light style']]);
// The support label of the visible mode row.
const support = () => walk(adw).filter((w) => w instanceof Gtk.Label && ['Supported', 'No GTK 4 styles'].includes(w.label)
  && w.get_ancestor(Adw.ActionRow.$gtype)?.visible === true).map((l) => (l as Gtk.Label).label);
check('libadwaita: light support from status themed', support(), ['No GTK 4 styles']);
settings.set_string('gtk-theme-light', 'Colloid');
check('libadwaita: light support follows the key', [adwRows(), support()], [[['Colloid', 'Light style']], ['Supported']]);
settings.set_string('gtk-theme-light', '');
toggles.active_name = 'dark';
settings.set_boolean(LIBADWAITA_ENABLED_KEY, false);
writes.length = 0;

const banner = stylePage.banner!;
// AdwBanner reads back a null button-label as '': no button either way.
const shown = () => (banner.revealed ? [banner.title, banner.button_label || null] : 'hidden');
check('banner: active', shown(), 'hidden');
status.update({ userThemes: ut({ enabled: false, state: 'inactive' }) });
check('banner: disabled', shown(), ['Shell themes need the User Themes extension', 'Enable']);
status.update({ userThemes: ut({ state: 'failed' }) });
check('banner: failed', shown(), ['User Themes failed to load', null]);
status.update({ userThemes: ut({ state: 'inactive' }) });
check('banner: enabled, not running', shown(), ['User Themes is enabled but not running', null]);
status.update({ userThemes: ut({ installed: false, enabled: false, state: 'unknown' }) });
check('banner: not installed', shown(), ['Shell themes need the User Themes extension, which is not installed', null]);
settings.set_boolean('shell-theme-enabled', false);
check('banner: shell target off', shown(), 'hidden');

const groups = walk(win).filter((w) => w instanceof Adw.PreferencesGroup);
const followRow = walk(win).find((w) => w instanceof Adw.SwitchRow && w.title === 'Dark Style Follows Night Light') as Adw.SwitchRow;
check('night light: first group holds the row', walk(groups[0]).includes(followRow), true);
check('night light: switch off, automatic schedule', [followRow.active, followRow.subtitle], [false, 'Sunset to sunrise']);
nightLight.set_boolean(SCHEDULE_AUTOMATIC_KEY, false);
check('night light: manual schedule', followRow.subtitle, '21:30 – 05:45');
nightLight.set_double(SCHEDULE_FROM_KEY, 6);
nightLight.set_double(SCHEDULE_TO_KEY, 18.5);
check('night light: manual hours edited', followRow.subtitle, '06:00 – 18:30');
nightLight.set_boolean(NIGHT_LIGHT_ENABLED_KEY, false);
check('night light: Night Light off', followRow.subtitle, 'Night Light is off');
nightLight.set_boolean(NIGHT_LIGHT_ENABLED_KEY, true);
nightLight.set_boolean(SCHEDULE_AUTOMATIC_KEY, true);
check('night light: back to automatic', followRow.subtitle, 'Sunset to sunrise');
nlWrites.length = 0;
const nlButton = () => walk(followRow).find((w) => w instanceof Gtk.Button && w.tooltip_text === 'Night Light Settings') as Gtk.Button;
check('night light: settings button', [nlButton().visible, nlButton().has_css_class('flat')], [true, true]);
status.update({ controlCenterInstalled: false });
check('night light: settings button hidden without GNOME Settings', nlButton().visible, false);
status.update({ controlCenterInstalled: true });
nlButton().emit('clicked');
check('night light: settings button passes a Gdk.AppLaunchContext', status.nightLightContext instanceof Gdk.AppLaunchContext, true);
check('night light: no toast', labels().filter((l) => l.startsWith('Cannot open GNOME Settings')), []);
status.update({ controlCenterLaunchFails: true });
// The overlay shows one toast at a time: drop the Mural one first.
(walk(win).find((w) => w instanceof Adw.ToastOverlay) as Adw.ToastOverlay).dismiss_all();
while (GLib.MainContext.default().iteration(false));
nlButton().emit('clicked');
while (GLib.MainContext.default().iteration(false));
check('night light: launch error toast', labels().filter((l) => l.startsWith('Cannot open GNOME Settings')), ['Cannot open GNOME Settings: Fake: launch failed']);
status.update({ controlCenterLaunchFails: false });
writes.length = 0;
followRow.active = true;
check('night light: the switch writes only its key', [writes.splice(0), settings.get_boolean('follow-night-light')], [['follow-night-light=true'], true]);
settings.set_boolean('follow-night-light', false);
check('night light: external key change moves the switch', followRow.active, false);
check('night light: the page wrote nothing to the Night Light schema', nlWrites, []);

win.close();
print(failed ? `${failed} failed` : 'all passed');
System.exit(failed ? 1 : 0);
