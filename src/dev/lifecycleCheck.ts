// Lifecycle check of the prefs window under gjs: N times per variant, fill a window (an
// Adw.PreferencesWindow with addPage as src/prefs.ts does, and an Adw.Window with each layout of
// src/ui/layouts.ts; fake catalog and status), present it (realized, on the private broadway
// display), show the page holding the editor, flip the follow-night-light switch and each
// Light/Dark toggle (all toggles and the editor must follow), close it (close-request teardown);
// then force GC and check through WeakRefs that no window, page, group or WallpaperEditor is
// still alive. Run via `npm run check:gjs` (scripts/gjs-check.sh).
// usage: lifecycle-check.js <schema dir> [n]
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';
import { WallpaperEditor } from 'mural';
import { SignalConnections } from '../adapters/signals.js';
import { NIGHT_LIGHT_SCHEMA } from '../lib/nightLight.js';
import { LIBADWAITA_ENABLED_KEY } from '../lib/targets.js';
import { buildLayout, LAYOUTS, type LayoutName } from '../ui/layouts.js';
import { addPage } from '../ui/page.js';
import { fakeCatalog } from './fakeCatalog.js';
import { FakeStatus } from './fakeStatus.js';

const SCHEMA_ID = 'org.gnome.shell.extensions.user-theme-sync';
const N = Number(ARGV[1] ?? 4);
const source = Gio.SettingsSchemaSource.new_from_directory(ARGV[0], Gio.SettingsSchemaSource.get_default(), false);
const schema = source.lookup(SCHEMA_ID, false);
if (!schema) throw new Error(`schema ${SCHEMA_ID} not found in ${ARGV[0]}`);

let failed = 0;
function check(name: string, got: unknown, want: unknown): void {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  print(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
  }));
}

function walk(w: Gtk.Widget, out: Gtk.Widget[] = []): Gtk.Widget[] {
  out.push(w);
  for (let c = w.get_first_child(); c; c = c.get_next_sibling()) walk(c, out);
  return out;
}

type Kind = 'window' | 'page' | 'group' | 'editor';
const tracked = new Map<string, WeakRef<object>[]>();
const track = (variant: string, kind: Kind, o: object) => {
  const key = `${variant} ${kind}`;
  if (!tracked.has(key)) tracked.set(key, []);
  tracked.get(key)!.push(new WeakRef(o));
};
const count = (live: boolean) => Object.fromEntries([...tracked].map(([k, refs]) => [k, live ? refs.filter((r) => r.deref() !== undefined).length : refs.length]));

/** Fake status and Night Light settings; Per-Monitor Wallpaper missing on odd cycles. */
function fakes(settings: Gio.Settings, i: number): { status: FakeStatus; nightLight: Gio.Settings } {
  const nlSchema = Gio.SettingsSchemaSource.get_default()?.lookup(NIGHT_LIGHT_SCHEMA, true);
  if (!nlSchema) throw new Error(`schema ${NIGHT_LIGHT_SCHEMA} not installed`);
  const nightLight = new Gio.Settings({ settings_schema: nlSchema, backend: Gio.memory_settings_backend_new() });
  const ext = { installed: i % 2 === 0, enabled: i % 2 === 0, state: i % 2 === 0 ? 'active' : 'unknown' } as const;
  const status = new FakeStatus({
    mode: 'dark', userThemes: { installed: true, enabled: true, state: 'active' }, perMonitorWallpaper: ext,
    userGtkCss: false, recordUnwritable: false, muralInstalled: true, muralLaunchFails: false,
    controlCenterInstalled: i % 2 === 0, controlCenterLaunchFails: false,
  }, settings, fakeCatalog);
  return { status, nightLight };
}

/** src/prefs.ts fillPreferencesWindow with the fake status. */
function fill(window: Adw.PreferencesWindow, settings: Gio.Settings, i: number): void {
  const { status, nightLight } = fakes(settings, i);
  addPage(window, settings, fakeCatalog, status, nightLight, () => status.destroy());
}

/** A layout as the dev host shows it: in a toast overlay, the same teardown as addPage. */
function fillLayout(window: Adw.Window, layout: LayoutName, settings: Gio.Settings, i: number): void {
  const { status, nightLight } = fakes(settings, i);
  const signals = new SignalConnections();
  const view = buildLayout(layout, {
    settings, catalog: fakeCatalog, status, libadwaitaEnabled: settings.create_action(LIBADWAITA_ENABLED_KEY), nightLight, signals,
  });
  window.set_default_size(view.width, view.height);
  window.content = new Adw.ToastOverlay({ child: view.content });
  teardown(window, signals, status);
}

function teardown(window: Adw.Window, signals: SignalConnections, status: FakeStatus): void {
  window.connect('close-request', () => {
    signals.disconnectAll();
    status.destroy();
    return false;
  });
}

// 'prefs': addPage into an Adw.PreferencesWindow (src/prefs.ts); the others: buildLayout in an Adw.Window.
const VARIANTS = ['prefs', ...LAYOUTS] as const;
type Variant = (typeof VARIANTS)[number];
// Light/Dark toggles per variant, all on one ModeView.
const TOGGLES: Record<Variant, number> = { prefs: 1, current: 1, a: 2, b: 1, c: 3 };

/** One open-use-close cycle; returns nothing so no reference outlives it. */
async function cycle(variant: Variant, i: number): Promise<void> {
  const settings = new Gio.Settings({ settings_schema: schema!, backend: Gio.memory_settings_backend_new() });
  let window: Adw.Window;
  if (variant === 'prefs') {
    const prefs = new Adw.PreferencesWindow({ default_width: 640, default_height: 1000 });
    fill(prefs, settings, i);
    window = prefs;
  } else {
    window = new Adw.Window();
    fillLayout(window, variant, settings, i);
  }
  window.present();
  await sleep(300);
  const name = `${variant} cycle ${i}`;
  // Pages of A and C: show the one with the editor, so it is realized.
  const stack = walk(window).find((w) => w instanceof Adw.ViewStack && w.get_child_by_name('wallpaper') !== null) as Adw.ViewStack | undefined;
  if (stack) {
    stack.visible_child_name = 'wallpaper';
    await sleep(100);
  }
  if (variant === 'c') {
    check(`${name}: content title follows the page`, (stack!.get_ancestor(Adw.NavigationPage.$gtype) as Adw.NavigationPage).title, 'Wallpaper');
  }
  const widgets = walk(window);
  track(variant, 'window', window);
  for (const w of widgets) {
    if (w instanceof Adw.PreferencesPage) track(variant, 'page', w);
    else if (w instanceof Adw.PreferencesGroup) track(variant, 'group', w);
    else if (w instanceof WallpaperEditor) track(variant, 'editor', w);
  }
  const editor = widgets.find((w) => w instanceof WallpaperEditor) as WallpaperEditor;
  const toggles = widgets.filter((w) => w instanceof Adw.ToggleGroup && w.get_ancestor(WallpaperEditor.$gtype) === null) as Adw.ToggleGroup[];
  check(`${name}: editor realized`, editor.get_realized(), true);
  const follow = widgets.find((w) => w instanceof Adw.SwitchRow && w.title === 'Dark Style Follows Night Light') as Adw.SwitchRow;
  follow.active = true;
  check(`${name}: follow switch writes the key`, settings.get_boolean('follow-night-light'), true);
  check(`${name}: Light/Dark toggles`, toggles.length, TOGGLES[variant]);
  for (const [t, toggle] of toggles.entries()) {
    for (const mode of ['light', 'dark']) {
      toggle.active_name = mode;
      check(`${name}: toggle ${t} ${mode}: toggles, editor`, [toggles.map((g) => g.active_name), editor.mode], [toggles.map(() => mode), mode]);
    }
  }
  window.close();
}

async function collect(): Promise<void> {
  // Each round frees one more level of the widget tree (toggle refs drop from the main loop). No
  // WeakRef.deref() before the end: with a deref in each round the targets stayed alive.
  for (let round = 0; round < 60; round++) {
    System.gc();
    while (GLib.MainContext.default().iteration(false));
    await sleep(20);
  }
}

async function main(): Promise<void> {
  Adw.init();
  for (const variant of VARIANTS) for (let i = 0; i < N; i++) await cycle(variant, i);
  await collect();
  const total = count(false);
  print(`tracked: ${JSON.stringify(total)}`);
  check(`alive after ${N} cycles per variant`, count(true), Object.fromEntries(Object.keys(total).map((k) => [k, 0])));
}

const loop = new GLib.MainLoop(null, false);
main().catch((e) => {
  failed++;
  print(`FAIL exception: ${e}\n${e?.stack}`);
}).finally(() => loop.quit());
loop.run();
print(failed ? `${failed} failed` : 'all passed');
System.exit(failed ? 1 : 0);
