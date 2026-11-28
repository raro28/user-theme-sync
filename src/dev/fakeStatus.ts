import type Gio from 'gi://Gio';
import type { Mode } from '../lib/scheme.js';
import type { Catalog, LibadwaitaStatus, PrefsStatus, StatusSnapshot, UserThemesStatus } from '../ui/types.js';

/** Inputs the host's mock menu flips. */
export interface FakeEnv {
  mode: Mode;
  userThemes: UserThemesStatus;
  /** A user-owned ~/.config/gtk-4.0/gtk.css exists. */
  userGtkCss: boolean;
}

/**
 * Fake PrefsStatus for the dev host. libadwaita status imitates feat/backend's planLinks for the
 * active mode: disabled, then unsupported (theme without GTK 4 styles), then conflict, else linked.
 */
export class FakeStatus implements PrefsStatus {
  private listeners: (() => void)[] = [];

  /** Called with a message when the page triggers an action that has no real effect here. */
  notify: (message: string) => void = () => {};

  constructor(
    private env: FakeEnv,
    private settings: Gio.Settings,
    private catalog: Catalog,
    private libadwaitaEnabled: Gio.Action,
  ) {
    settings.connect('changed', () => this.emit());
    libadwaitaEnabled.connect('notify::state', () => this.emit());
  }

  get current(): FakeEnv {
    return this.env;
  }

  snapshot(): StatusSnapshot {
    return { mode: this.env.mode, userThemes: { ...this.env.userThemes }, libadwaita: this.libadwaita() };
  }

  subscribe(onChange: () => void): void {
    this.listeners.push(onChange);
  }

  update(patch: Partial<FakeEnv>): void {
    this.env = { ...this.env, ...patch };
    this.emit();
  }

  enableUserThemes(): void {
    this.update({ userThemes: { ...this.env.userThemes, enabled: true } });
    this.notify('Fake: User Themes enabled');
  }

  openMural(): void {
    this.notify('Fake: would launch Mural');
  }

  private libadwaita(): LibadwaitaStatus {
    if (!(this.libadwaitaEnabled.state?.get_boolean() ?? false)) return { status: 'disabled', conflicts: [] };
    const id = this.settings.get_string(`gtk-theme-${this.env.mode}`);
    if (!this.catalog.list('gtk').find((t) => t.id === id)?.libadwaita) return { status: 'unsupported', conflicts: [] };
    if (this.env.userGtkCss) return { status: 'conflict', conflicts: ['gtk.css'] };
    return { status: 'linked', conflicts: [] };
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
