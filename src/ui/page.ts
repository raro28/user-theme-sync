import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import type { Catalog } from '../lib/catalog.js';
import { settingsKey } from '../lib/targets.js';
import { libadwaitaGroup } from './libadwaita.js';
import { ModeView } from './modeView.js';
import { modeSwitcherGroup, perModeGroups } from './perMode.js';
import { installStyle } from './style.js';
import type { PageOptions, PrefsStatus } from './types.js';
import { wallpaperGroup } from './wallpaper.js';

/**
 * The preferences page. Shared by prefs.ts (gnome-extensions-app process) and
 * src/dev/prefsHost.ts (standalone gjs host), so it must not import resource:// modules.
 */
export function buildPage(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  options: PageOptions = {},
): Adw.PreferencesPage {
  installStyle();
  const page = new Adw.PreferencesPage({ title: 'Themes', icon_name: 'applications-graphics-symbolic' });
  page.banner = userThemesBanner(settings, status);

  // One mode is edited at a time, picked with the toggle group; it starts on the system mode.
  const view = new ModeView();
  view.mode = status.snapshot().mode;
  page.add(modeSwitcherGroup(status, view));
  for (const group of perModeGroups(settings, catalog, view)) page.add(group);
  page.add(libadwaitaGroup(settings, catalog, status, options, view));
  page.add(wallpaperGroup(status, view));
  return page;
}

/** Shown while the shell target is on and User Themes is not installed and enabled. */
function userThemesBanner(settings: Gio.Settings, status: PrefsStatus): Adw.Banner {
  const key = settingsKey('shell', 'enabled');
  const banner = new Adw.Banner();
  const sync = () => {
    const { installed, enabled } = status.snapshot().userThemes;
    banner.title = installed
      ? 'Shell themes need the User Themes extension'
      : 'Shell themes need the User Themes extension, which is not installed';
    banner.button_label = installed ? 'Enable' : null;
    banner.revealed = settings.get_boolean(key) && !(installed && enabled);
  };
  sync();
  settings.connect(`changed::${key}`, sync);
  status.subscribe(sync);
  banner.connect('button-clicked', () => status.enableUserThemes());
  return banner;
}
