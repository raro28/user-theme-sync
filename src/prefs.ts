import type Adw from 'gi://Adw';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { loadCatalog } from './adapters/catalog.js';
import { launchMural } from './adapters/mural.js';
import { enableUserThemes } from './adapters/settings.js';
import { SignalConnections } from './adapters/signals.js';
import { LiveStatus } from './adapters/status.js';
import { LIBADWAITA_ENABLED_KEY } from './lib/targets.js';
import { buildPage } from './ui/page.js';
import type { PrefsStatus } from './ui/types.js';

export default class UserThemeSyncPreferences extends ExtensionPreferences {
  async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const settings = this.getSettings();
    const catalog = loadCatalog();
    const live = new LiveStatus(settings);
    const status: PrefsStatus = {
      snapshot: () => live.snapshot(),
      subscribe: (onChange) => live.subscribe(onChange),
      enableUserThemes,
      openMural: launchMural,
    };
    const signals = new SignalConnections();
    try {
      window.add(buildPage(settings, catalog, status, settings.create_action(LIBADWAITA_ENABLED_KEY), signals));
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
}
