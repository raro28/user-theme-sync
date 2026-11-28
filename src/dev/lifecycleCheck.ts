// Lifecycle check of the prefs window under gjs: N times, fill an Adw.PreferencesWindow the way
// src/prefs.ts does (fake catalog and status), present it (realized, on the private broadway
// display), flip the Light/Dark toggle, close it (close-request teardown); then force GC and check
// through WeakRefs that no window, page, group or WallpaperEditor is still alive.
// Run via `npm run check:gjs` (scripts/gjs-check.sh). usage: lifecycle-check.js <schema dir> [n]
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';
import { WallpaperEditor } from 'mural';
import { SignalConnections } from '../adapters/signals.js';
import { LIBADWAITA_ENABLED_KEY } from '../lib/targets.js';
import { buildPage } from '../ui/page.js';
import type { PrefsStatus } from '../ui/types.js';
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

const KINDS = ['window', 'page', 'group', 'editor'] as const;
const tracked = new Map<(typeof KINDS)[number], WeakRef<object>[]>(KINDS.map((k) => [k, []]));
const track = (kind: (typeof KINDS)[number], o: object) => tracked.get(kind)!.push(new WeakRef(o));
const alive = () => Object.fromEntries(KINDS.map((k) => [k, tracked.get(k)!.filter((r) => r.deref() !== undefined).length]));

/** src/prefs.ts fillPreferencesWindow, with the fake status in place of LiveStatus. */
async function fill(window: Adw.PreferencesWindow, settings: Gio.Settings): Promise<void> {
  const live = new FakeStatus({ mode: 'dark', userThemes: { installed: true, enabled: true, state: 'active' }, userGtkCss: false, recordUnwritable: false, muralInstalled: true }, settings, fakeCatalog);
  const status: PrefsStatus = {
    snapshot: () => live.snapshot(),
    subscribe: (onChange) => live.subscribe(onChange),
    enableUserThemes: () => live.enableUserThemes(),
    openMural: () => live.openMural(),
  };
  const signals = new SignalConnections();
  try {
    window.add(buildPage(settings, fakeCatalog, status, settings.create_action(LIBADWAITA_ENABLED_KEY), signals));
  } catch (e) {
    signals.disconnectAll();
    live.destroy();
    throw e;
  }
  window.connect('close-request', () => {
    signals.disconnectAll();
    live.destroy();
    return false;
  });
}

/** One open-use-close cycle; returns nothing so no reference outlives it. */
async function cycle(i: number): Promise<void> {
  const settings = new Gio.Settings({ settings_schema: schema!, backend: Gio.memory_settings_backend_new() });
  const window = new Adw.PreferencesWindow({ default_width: 640, default_height: 1000 });
  await fill(window, settings);
  window.present();
  await sleep(300);
  const widgets = walk(window);
  track('window', window);
  for (const w of widgets) {
    if (w instanceof Adw.PreferencesPage) track('page', w);
    else if (w instanceof Adw.PreferencesGroup) track('group', w);
    else if (w instanceof WallpaperEditor) track('editor', w);
  }
  const editor = widgets.find((w) => w instanceof WallpaperEditor) as WallpaperEditor;
  const toggles = widgets.find((w) => w instanceof Adw.ToggleGroup && w.get_ancestor(WallpaperEditor.$gtype) === null) as Adw.ToggleGroup;
  check(`cycle ${i}: editor realized`, editor.get_realized(), true);
  for (const mode of ['light', 'dark']) {
    toggles.active_name = mode;
    check(`cycle ${i}: editor follows ${mode}`, editor.mode, mode);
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
  for (let i = 0; i < N; i++) await cycle(i);
  await collect();
  print(`tracked: ${JSON.stringify(Object.fromEntries(KINDS.map((k) => [k, tracked.get(k)!.length])))}`);
  check(`alive after ${N} cycles`, alive(), Object.fromEntries(KINDS.map((k) => [k, 0])));
}

const loop = new GLib.MainLoop(null, false);
main().catch((e) => {
  failed++;
  print(`FAIL exception: ${e}\n${e?.stack}`);
}).finally(() => loop.quit());
loop.run();
print(failed ? `${failed} failed` : 'all passed');
System.exit(failed ? 1 : 0);
