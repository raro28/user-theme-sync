import type Gio from 'gi://Gio';
import type { Mode } from '../lib/scheme.js';

// Mirrors the interface src/lib/catalog.ts will export (feat/backend). Swap the import when it lands.
export type TargetId = 'gtk' | 'icons' | 'cursor' | 'shell';
export interface ThemeInfo { id: string; name: string; libadwaita?: boolean }
export interface Catalog { list(target: TargetId): ThemeInfo[] }

/** Environment state the page presents. Provided by adapters in prefs.ts, by fakes in the dev host. */
export interface StatusSnapshot {
  mode: Mode;
  userThemesEnabled: boolean;
  /** Path of a user-owned gtk-4.0/gtk.css that blocks the libadwaita override, or null. */
  libadwaitaConflict: string | null;
}

export interface PrefsStatus {
  snapshot(): StatusSnapshot;
  subscribe(onChange: () => void): void;
  enableUserThemes(): void;
  openMural(): void;
}

export type Variant = 'a' | 'b';

export interface PageOptions {
  variant: Variant;
  /**
   * Boolean action for `libadwaita-enabled`, a key not in the schema yet. Pass
   * `settings.create_action('libadwaita-enabled')` once it exists. Unset: the switch is insensitive.
   */
  libadwaitaEnabled?: Gio.Action;
}
