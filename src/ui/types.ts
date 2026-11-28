import type Gio from 'gi://Gio';
import type { StatusSnapshot } from '../adapters/status.js';

/** Environment state and actions the page uses. LiveStatus-backed in prefs.ts, fake in the dev host. */
export interface PrefsStatus {
  snapshot(): StatusSnapshot;
  /** Called after any snapshot field changes, including libadwaita status after a settings change. */
  subscribe(onChange: () => void): void;
  enableUserThemes(): void;
  openMural(): void;
}

export interface PageOptions {
  /** Boolean action for `libadwaita-enabled`. Unset: the switch is insensitive. */
  libadwaitaEnabled?: Gio.Action;
}
