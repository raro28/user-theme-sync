import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type { LinkPlan } from '../lib/libadwaita.js';
import type { Mode } from '../lib/scheme.js';
import { COLOR_SCHEME_KEY, DISABLED_EXTENSIONS_KEY, ENABLED_EXTENSIONS_KEY, INTERFACE_SCHEMA, SHELL_SCHEMA } from '../lib/targets.js';
import { libadwaitaStatus } from './libadwaita.js';
import { currentMode, userThemesStatus, type UserThemesStatus } from './settings.js';
import { SignalConnections } from './signals.js';

/** Delay before re-querying after a change of this extension's keys or color-scheme, so the shell's link sync has run. */
const SETTLE_MS = 300;

/** Environment state the prefs page presents. */
export interface StatusSnapshot {
  /** Active system mode. */
  mode: Mode;
  userThemes: UserThemesStatus;
  /** For the active mode's Legacy apps theme. */
  libadwaita: Pick<LinkPlan, 'status' | 'conflicts' | 'error'>;
}

/**
 * Status for the prefs process, kept current: re-queried at once on color-scheme and
 * enabled-/disabled-extensions changes, and SETTLE_MS after a change of `settings` or
 * color-scheme. `destroy()` disconnects everything and drops the subscribers.
 */
export class LiveStatus {
  private readonly signals = new SignalConnections();
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly shell = new Gio.Settings({ schema_id: SHELL_SCHEMA });
  private readonly listeners: (() => void)[] = [];
  private current: StatusSnapshot;
  private timer = 0;

  constructor(private readonly settings: Gio.Settings) {
    this.current = this.query();
    this.signals.add(settings, settings.connect('changed', () => this.refreshSoon()));
    this.signals.add(this.iface, this.iface.connect(`changed::${COLOR_SCHEME_KEY}`, () => {
      this.refresh();
      this.refreshSoon();
    }));
    for (const key of [ENABLED_EXTENSIONS_KEY, DISABLED_EXTENSIONS_KEY])
      this.signals.add(this.shell, this.shell.connect(`changed::${key}`, () => this.refresh()));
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
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
    this.listeners.length = 0;
  }

  private query(): StatusSnapshot {
    return { mode: currentMode(this.iface), userThemes: userThemesStatus(), libadwaita: libadwaitaStatus(this.settings) };
  }

  private refresh(): void {
    this.current = this.query();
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
