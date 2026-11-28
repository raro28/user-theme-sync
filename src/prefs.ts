import type Adw from 'gi://Adw';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { buildPage } from './ui/page.js';
import type { Catalog } from './lib/catalog.js';
import type { PrefsStatus } from './ui/types.js';

// Placeholders until the backend (src/lib/catalog.ts, status adapters) lands on main.
const EMPTY_CATALOG: Catalog = { list: () => [] };
const STATIC_STATUS: PrefsStatus = {
  snapshot: () => ({
    mode: 'light',
    userThemes: { installed: true, enabled: true },
    libadwaita: { status: 'disabled', conflicts: [] },
  }),
  subscribe: () => {},
  enableUserThemes: () => {},
  openMural: () => {},
};

export default class UserThemeSyncPreferences extends ExtensionPreferences {
  async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    window.add(buildPage(this.getSettings(), EMPTY_CATALOG, STATIC_STATUS));
  }
}
