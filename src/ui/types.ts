import type Gio from 'gi://Gio';
import type { Mode } from '../lib/scheme.js';

// Mirrors the interface src/lib/catalog.ts will export (feat/backend). Swap the import when it lands.
export type TargetId = 'gtk' | 'icons' | 'cursor' | 'shell';
export interface ThemeInfo { id: string; name: string; libadwaita?: boolean }
export interface Catalog { list(target: TargetId): ThemeInfo[] }

/** Mirrors UserThemesStatus from src/adapters/settings.ts (feat/backend). */
export interface UserThemesStatus { installed: boolean; enabled: boolean }

/** Mirrors LinkStatus from src/lib/libadwaita.ts (feat/backend). */
export type LinkStatus = 'disabled' | 'unsupported' | 'linked' | 'conflict';

/** The fields of LinkPlan (src/lib/libadwaita.ts) the page shows; a LinkPlan is assignable. */
export interface LibadwaitaStatus {
  /** For the active mode's Legacy apps theme. */
  status: LinkStatus;
  /** Entries of ~/.config/gtk-4.0 not owned by this extension, e.g. 'gtk.css'. */
  conflicts: readonly string[];
}

/** Environment state the page presents. Provided by adapters in prefs.ts, by fakes in the dev host. */
export interface StatusSnapshot {
  /** Active system mode. */
  mode: Mode;
  userThemes: UserThemesStatus;
  libadwaita: LibadwaitaStatus;
}

export interface PrefsStatus {
  snapshot(): StatusSnapshot;
  /** Called after any snapshot field changes, including libadwaita status after a settings change. */
  subscribe(onChange: () => void): void;
  enableUserThemes(): void;
  openMural(): void;
}

export type Variant = 'a' | 'b';

export interface PageOptions {
  variant: Variant;
  /**
   * Boolean action for `libadwaita-enabled` (added to the schema on feat/backend). Pass
   * `settings.create_action('libadwaita-enabled')`. Unset: the switch is insensitive.
   */
  libadwaitaEnabled?: Gio.Action;
}
