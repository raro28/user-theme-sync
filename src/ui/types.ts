import type Gio from 'gi://Gio';
import type { StatusSnapshot } from '../adapters/status.js';

/** Environment state and actions the page uses. LiveStatus-backed in prefs.ts, fake in the dev host. */
export interface PrefsStatus {
  snapshot(): StatusSnapshot;
  /** Called after any snapshot field changes, including libadwaita status after a settings change. */
  subscribe(onChange: () => void): void;
  enableUserThemes(): void;
  /** Launches the Mural app with `context` (the page's display); throws when that fails. */
  openMural(context: Gio.AppLaunchContext): void;
  /** Opens GNOME Settings at Night Light with `context` (the page's display); throws when that fails. */
  openNightLightSettings(context: Gio.AppLaunchContext): void;
}
