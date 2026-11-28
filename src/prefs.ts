import type Adw from 'gi://Adw';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { loadCatalog } from './adapters/catalog.js';
import { enableUserThemes } from './adapters/settings.js';
import { SignalConnections } from './adapters/signals.js';
import { LiveStatus } from './adapters/status.js';
import { LIBADWAITA_ENABLED_KEY } from './lib/targets.js';
import { buildPage } from './ui/page.js';
import type { PrefsStatus } from './ui/types.js';

export default class UserThemeSyncPreferences extends ExtensionPreferences {
  async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const settings = this.getSettings();
    const live = new LiveStatus(settings);
    const status: PrefsStatus = {
      snapshot: () => live.snapshot(),
      subscribe: (onChange) => live.subscribe(onChange),
      enableUserThemes,
      // WIP: Mural is not launched yet.
      openMural: () => {},
    };
    const signals = new SignalConnections();
    window.add(buildPage(settings, loadCatalog(), status, settings.create_action(LIBADWAITA_ENABLED_KEY), signals));
    window.connect('close-request', () => {
      signals.disconnectAll();
      live.destroy();
      return false;
    });
  }
}
