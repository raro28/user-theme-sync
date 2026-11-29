import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { extensionRunState, type ExtensionRunState, type ExtensionStatus, type UserThemesStatus } from '../lib/extensions.js';
import type { LinkPlan } from '../lib/libadwaita.js';
import type { Mode } from '../lib/scheme.js';
import {
  COLOR_SCHEME_KEY, DISABLED_EXTENSIONS_KEY, ENABLED_EXTENSIONS_KEY, INTERFACE_SCHEMA, PER_MONITOR_WALLPAPER_UUID, SHELL_SCHEMA,
  USER_THEME_UUID,
} from '../lib/targets.js';
import { gtk4ConfigDir, libadwaitaStatePath } from './env.js';
import { libadwaitaStatus } from './libadwaita.js';
import { controlCenterApp } from './controlCenter.js';
import { muralApp } from './mural.js';
import { currentMode, perMonitorWallpaperStatus, userThemesStatus } from './settings.js';
import { SignalConnections } from './signals.js';

/**
 * Delay before re-querying after a change of this extension's keys or color-scheme, so the shell's
 * link sync has run, and after the last file event in a watched dir.
 */
const SETTLE_MS = 300;

const SHELL_BUS_NAME = 'org.gnome.Shell';
const SHELL_PATH = '/org/gnome/Shell';
const SHELL_EXTENSIONS_IFACE = 'org.gnome.Shell.Extensions';
const DBUS_TIMEOUT_MS = 1000;

/** Snapshot field holding each watched extension's status. */
const WATCHED = { [USER_THEME_UUID]: 'userThemes', [PER_MONITOR_WALLPAPER_UUID]: 'perMonitorWallpaper' } as const;
type Watched = keyof typeof WATCHED;
const isWatched = (uuid: string): uuid is Watched => Object.hasOwn(WATCHED, uuid);

/**
 * Extension `uuid`'s state from the shell's GetExtensionInfo (read-only, async). `done` gets
 * 'unknown' when the call fails; it is not called once `cancellable` is cancelled.
 */
function extensionRunStateOf(
  bus: Gio.DBusConnection,
  uuid: string,
  cancellable: Gio.Cancellable,
  done: (state: ExtensionRunState) => void,
): void {
  bus.call(SHELL_BUS_NAME, SHELL_PATH, SHELL_EXTENSIONS_IFACE, 'GetExtensionInfo',
    new GLib.Variant('(s)', [uuid]), new GLib.VariantType('(a{sv})'), Gio.DBusCallFlags.NO_AUTO_START,
    DBUS_TIMEOUT_MS, cancellable, (_bus, result) => {
      let state: ExtensionRunState = 'unknown';
      try {
        const [info] = bus.call_finish(result).recursiveUnpack() as [Record<string, unknown>];
        state = extensionRunState(typeof info.state === 'number' ? info.state : null);
      } catch {
        // 'unknown'
      }
      if (!cancellable.is_cancelled()) done(state);
    });
}

/** Environment state the prefs page presents. */
export interface StatusSnapshot {
  /** Active system mode. */
  mode: Mode;
  userThemes: UserThemesStatus;
  perMonitorWallpaper: ExtensionStatus;
  /** For the active mode's Legacy apps theme. */
  libadwaita: Pick<LinkPlan, 'status' | 'conflicts' | 'error'>;
  /** The Mural app (`dev.muy.Mural.desktop`) is installed. */
  muralInstalled: boolean;
  /** GNOME Settings (`org.gnome.Settings.desktop`) is installed. */
  controlCenterInstalled: boolean;
}

/**
 * Status for the prefs process, kept current: re-queried at once on color-scheme and
 * enabled-/disabled-extensions changes and on the shell's ExtensionStateChanged for User Themes or
 * Per-Monitor Wallpaper, and SETTLE_MS after a change of `settings` or
 * color-scheme or the last file event in the gtk-4.0 config dir or the link record's dir.
 * Each extension's `state` comes from an async GetExtensionInfo started by each re-query (the
 * previous calls are cancelled); until it replies the snapshot keeps the last state ('unknown' at
 * first), and the reply re-notifies the subscribers when the state changed.
 * `destroy()` disconnects everything, cancels the file monitors and the pending D-Bus calls,
 * unsubscribes from D-Bus and drops the subscribers.
 */
export class LiveStatus {
  private readonly signals = new SignalConnections();
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly shell = new Gio.Settings({ schema_id: SHELL_SCHEMA });
  private readonly listeners: (() => void)[] = [];
  private readonly monitors: Gio.FileMonitor[] = [];
  private readonly bus = sessionBus();
  private stateSubscription = 0;
  private readonly runStates = new Map<Watched, ExtensionRunState>();
  private stateCalls: Gio.Cancellable | null = null;
  private current: StatusSnapshot;
  private timer = 0;

  constructor(private readonly settings: Gio.Settings) {
    this.current = this.query();
    this.queryRunStates();
    this.stateSubscription = this.bus?.signal_subscribe(SHELL_BUS_NAME, SHELL_EXTENSIONS_IFACE, 'ExtensionStateChanged',
      SHELL_PATH, null, Gio.DBusSignalFlags.NONE, (_bus, _sender, _path, _iface, _signal, params) => {
        const [uuid] = params.recursiveUnpack() as [string];
        if (isWatched(uuid)) this.refresh();
      }) ?? 0;
    this.signals.add(settings, settings.connect('changed', () => this.refreshSoon()));
    this.signals.add(this.iface, this.iface.connect(`changed::${COLOR_SCHEME_KEY}`, () => {
      this.refresh();
      this.refreshSoon();
    }));
    for (const key of [ENABLED_EXTENSIONS_KEY, DISABLED_EXTENSIONS_KEY])
      this.signals.add(this.shell, this.shell.connect(`changed::${key}`, () => this.refresh()));
    for (const dir of [gtk4ConfigDir(), GLib.path_get_dirname(libadwaitaStatePath())]) this.watch(dir);
  }

  snapshot(): StatusSnapshot {
    return this.current;
  }

  /** `onChange` runs after each re-query. */
  subscribe(onChange: () => void): void {
    this.listeners.push(onChange);
  }

  destroy(): void {
    this.signals.disconnectAll();
    for (const monitor of this.monitors.splice(0)) monitor.cancel();
    this.stateCalls?.cancel();
    this.stateCalls = null;
    if (this.stateSubscription) this.bus?.signal_unsubscribe(this.stateSubscription);
    this.stateSubscription = 0;
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
    this.listeners.length = 0;
  }

  /** Re-queries SETTLE_MS after the last event in `dir`, also once `dir` is created. */
  private watch(dir: string): void {
    try {
      const monitor = Gio.File.new_for_path(dir).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
      this.monitors.push(monitor);
      this.signals.add(monitor, monitor.connect('changed', () => this.refreshSoon()));
    } catch (e) {
      console.warn(`[user-theme-sync] cannot watch ${dir}: ${e}`);
    }
  }

  private query(): StatusSnapshot {
    return {
      mode: currentMode(this.iface),
      userThemes: { ...userThemesStatus(), state: this.runState(USER_THEME_UUID) },
      perMonitorWallpaper: { ...perMonitorWallpaperStatus(), state: this.runState(PER_MONITOR_WALLPAPER_UUID) },
      libadwaita: libadwaitaStatus(this.settings),
      muralInstalled: muralApp() !== null,
      controlCenterInstalled: controlCenterApp() !== null,
    };
  }

  private runState(uuid: Watched): ExtensionRunState {
    return this.runStates.get(uuid) ?? 'unknown';
  }

  /** Starts GetExtensionInfo for each watched extension, cancelling pending ones; a changed state re-notifies. */
  private queryRunStates(): void {
    this.stateCalls?.cancel();
    this.stateCalls = null;
    if (!this.bus) return;
    const calls = new Gio.Cancellable();
    this.stateCalls = calls;
    for (const uuid of Object.keys(WATCHED) as Watched[]) {
      extensionRunStateOf(this.bus, uuid, calls, (state) => {
        if (state === this.runState(uuid)) return;
        this.runStates.set(uuid, state);
        const field = WATCHED[uuid];
        this.current = { ...this.current, [field]: { ...this.current[field], state } };
        this.emit();
      });
    }
  }

  private refresh(): void {
    this.current = this.query();
    this.emit();
    this.queryRunStates();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  private refreshSoon(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
      this.timer = 0;
      this.refresh();
      return GLib.SOURCE_REMOVE;
    });
  }
}

function sessionBus(): Gio.DBusConnection | null {
  try {
    return Gio.bus_get_sync(Gio.BusType.SESSION, null);
  } catch {
    return null;
  }
}
