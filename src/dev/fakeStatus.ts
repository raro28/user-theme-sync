import type Gio from 'gi://Gio';
import type { StatusSnapshot } from '../adapters/status.js';
import type { Catalog } from '../lib/catalog.js';
import type { ExtensionStatus, UserThemesStatus } from '../lib/extensions.js';
import type { Mode } from '../lib/scheme.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import type { PrefsStatus } from '../ui/types.js';

/** Inputs the host's mock menu flips. */
export interface FakeEnv {
  mode: Mode;
  userThemes: UserThemesStatus;
  perMonitorWallpaper: ExtensionStatus;
  /** A user-owned ~/.config/gtk-4.0/gtk.css exists. */
  userGtkCss: boolean;
  /** The link record (~/.local/state/user-theme-sync/libadwaita-links.json) cannot be written. */
  recordUnwritable: boolean;
  muralInstalled: boolean;
  /** openMural() throws. */
  muralLaunchFails: boolean;
  controlCenterInstalled: boolean;
  /** openNightLightSettings() throws. */
  controlCenterLaunchFails: boolean;
}

/**
 * Fake PrefsStatus for the dev host. libadwaita status imitates planLinks for the active mode:
 * disabled, then unsupported (theme without GTK 4 styles), then conflict, then error (record not
 * writable), else linked.
 */
export class FakeStatus implements PrefsStatus {
  private listeners: (() => void)[] = [];
  private readonly changedId: number;

  /** Called with a message when the page triggers an action that has no real effect here. */
  notify: (message: string) => void = () => {};

  constructor(
    private env: FakeEnv,
    private settings: Gio.Settings,
    private catalog: Catalog,
  ) {
    this.changedId = settings.connect('changed', () => this.emit());
  }

  /** Disconnects from `settings` and drops the subscribers, like `LiveStatus.destroy()`. */
  destroy(): void {
    this.settings.disconnect(this.changedId);
    this.listeners.length = 0;
  }

  get current(): FakeEnv {
    return this.env;
  }

  snapshot(): StatusSnapshot {
    return {
      mode: this.env.mode,
      userThemes: { ...this.env.userThemes },
      perMonitorWallpaper: { ...this.env.perMonitorWallpaper },
      libadwaita: this.libadwaita(),
      muralInstalled: this.env.muralInstalled,
      controlCenterInstalled: this.env.controlCenterInstalled,
    };
  }

  subscribe(onChange: () => void): void {
    this.listeners.push(onChange);
  }

  update(patch: Partial<FakeEnv>): void {
    this.env = { ...this.env, ...patch };
    this.emit();
  }

  enableUserThemes(): void {
    this.update({ userThemes: { ...this.env.userThemes, enabled: true, state: 'active' } });
    this.notify('Fake: User Themes enabled');
  }

  /** The context of the last openMural() call. */
  launchContext: Gio.AppLaunchContext | null = null;

  openMural(context: Gio.AppLaunchContext): void {
    this.launchContext = context;
    if (this.env.muralLaunchFails) throw new Error('Fake: launch failed');
    this.notify('Fake: would launch Mural');
  }

  /** The context of the last openNightLightSettings() call. */
  nightLightContext: Gio.AppLaunchContext | null = null;

  openNightLightSettings(context: Gio.AppLaunchContext): void {
    this.nightLightContext = context;
    if (this.env.controlCenterLaunchFails) throw new Error('Fake: launch failed');
    this.notify('Fake: would open GNOME Settings');
  }

  private libadwaita(): StatusSnapshot['libadwaita'] {
    if (!this.settings.get_boolean(LIBADWAITA_ENABLED_KEY)) return { status: 'disabled', conflicts: [] };
    const id = this.settings.get_string(settingsKey('gtk', this.env.mode));
    if (!this.catalog.list('gtk').find((t) => t.id === id)?.libadwaita) return { status: 'unsupported', conflicts: [] };
    if (this.env.userGtkCss) return { status: 'conflict', conflicts: ['gtk.css'] };
    if (this.env.recordUnwritable) {
      return { status: 'error', conflicts: [], error: 'cannot write the link record: ~/.local/state/user-theme-sync is not a directory' };
    }
    return { status: 'linked', conflicts: [] };
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
