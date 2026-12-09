import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import { SignalConnections } from '../adapters/signals.js';
import type { Catalog } from '../lib/catalog.js';
import { userThemesBannerKind, type UserThemesBannerKind } from '../lib/extensions.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import { libadwaitaGroup } from './libadwaita.js';
import { ModeView } from './modeView.js';
import { nightLightGroup } from './nightLight.js';
import { modeSwitcherGroup, perModeGroups } from './perMode.js';
import { installStyle } from './style.js';
import type { PrefsStatus } from './types.js';
import { wallpaperGroup } from './wallpaper.js';

// Default window size: each page fits without scrolling on a 1920x1080 display, except the Style
// page with both the User Themes banner and the libadwaita conflict row shown (about 40 px).
const WIDTH = 680;
const HEIGHT = 860;

/**
 * Adds the Style and Wallpaper pages to `window` (the window shows a switcher for them) and sets
 * its default size. Shared by prefs.ts (gnome-extensions-app process) and src/dev/prefsHost.ts
 * (standalone gjs host), so it must not import resource:// modules. `nightLight`: gsd-color's
 * settings (null when not installed). Handlers on `settings`, the `libadwaita-enabled` action and
 * `nightLight` go into the window's own `SignalConnections`. On `close-request`, and when building
 * throws, they are disconnected and `release` is called (it must drop `status`'s subscribers).
 * After that the window, the pages and their widgets can be collected.
 */
export function addPages(
  window: Adw.PreferencesWindow,
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  nightLight: Gio.Settings | null,
  release: () => void,
): void {
  const signals = new SignalConnections();
  try {
    installStyle();
    // One mode is edited at a time, picked with either page's toggle group; it starts on the
    // system mode.
    const view = new ModeView();
    view.mode = status.snapshot().mode;
    window.add(stylePage(settings, catalog, status, settings.create_action(LIBADWAITA_ENABLED_KEY), nightLight, view, signals));
    window.add(wallpaperPage(status, view));
  } catch (e) {
    signals.disconnectAll();
    release();
    throw e;
  }
  window.set_default_size(WIDTH, HEIGHT);
  window.connect('close-request', () => {
    signals.disconnectAll();
    release();
    return false;
  });
}

/**
 * Night Light, the Light/Dark toggle, Themes and libadwaita apps; the User Themes banner.
 * `libadwaitaEnabled`: `settings.create_action('libadwaita-enabled')`. Handlers on `settings`,
 * `libadwaitaEnabled` and `nightLight` go into `signals`.
 */
function stylePage(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  libadwaitaEnabled: Gio.Action,
  nightLight: Gio.Settings | null,
  view: ModeView,
  signals: SignalConnections,
): Adw.PreferencesPage {
  const page = new Adw.PreferencesPage({ name: 'style', title: 'Style', icon_name: 'preferences-desktop-appearance-symbolic' });
  page.banner = userThemesBanner(settings, status, signals);
  page.add(nightLightGroup(settings, nightLight, status, signals));
  page.add(modeSwitcherGroup(status, view));
  for (const group of perModeGroups(settings, catalog, view, signals)) page.add(group);
  page.add(libadwaitaGroup(settings, catalog, status, libadwaitaEnabled, view, signals));
  return page;
}

/** Its own Light/Dark toggle group on the same `view`, and the wallpaper editor. */
function wallpaperPage(status: PrefsStatus, view: ModeView): Adw.PreferencesPage {
  const page = new Adw.PreferencesPage({ name: 'wallpaper', title: 'Wallpaper', icon_name: 'preferences-desktop-wallpaper-symbolic' });
  page.add(modeSwitcherGroup(status, view));
  page.add(wallpaperGroup(status, view));
  return page;
}

const BANNER_TITLE: Record<Exclude<UserThemesBannerKind, 'hidden'>, string> = {
  'not-installed': 'Shell themes need the User Themes extension, which is not installed',
  failed: 'User Themes failed to load',
  disabled: 'Shell themes need the User Themes extension',
  'not-running': 'User Themes is enabled but not running',
};

/** Shown while the shell target is on and User Themes is not ACTIVE (`userThemesBannerKind`). */
function userThemesBanner(settings: Gio.Settings, status: PrefsStatus, signals: SignalConnections): Adw.Banner {
  const key = settingsKey('shell', 'enabled');
  const banner = new Adw.Banner();
  const sync = () => {
    const kind = userThemesBannerKind(settings.get_boolean(key), status.snapshot().userThemes);
    if (kind !== 'hidden') banner.title = BANNER_TITLE[kind];
    banner.button_label = kind === 'disabled' ? 'Enable' : null;
    banner.revealed = kind !== 'hidden';
  };
  sync();
  signals.add(settings, settings.connect(`changed::${key}`, sync));
  status.subscribe(sync);
  banner.connect('button-clicked', () => status.enableUserThemes());
  return banner;
}
