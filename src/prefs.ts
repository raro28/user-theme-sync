import type Adw from 'gi://Adw';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { loadCatalog } from './adapters/catalog.js';
import { launchNightLightSettings } from './adapters/controlCenter.js';
import { launchMural } from './adapters/mural.js';
import { nightLightSettings } from './adapters/nightLight.js';
import { enableUserThemes } from './adapters/settings.js';
import { LiveStatus } from './adapters/status.js';
import { addPages } from './ui/page.js';
import type { PrefsStatus } from './ui/types.js';

export default class UserThemeSyncPreferences extends ExtensionPreferences {
  // Not async, closures built in the helpers below: with this body in an async function every
  // closed window stayed alive (observed in the headless-shell prefs run; check:gjs does not
  // load this file).
  fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const settings = this.getSettings();
    const catalog = loadCatalog();
    const live = new LiveStatus(settings);
    addPages(window, settings, catalog, prefsStatus(live), nightLightSettings(), releaser(live));
    return Promise.resolve();
  }
}

function prefsStatus(live: LiveStatus): PrefsStatus {
  return {
    snapshot: () => live.snapshot(),
    subscribe: (onChange) => live.subscribe(onChange),
    enableUserThemes,
    openMural: launchMural,
    openNightLightSettings: launchNightLightSettings,
  };
}

function releaser(live: LiveStatus): () => void {
  return () => live.destroy();
}
