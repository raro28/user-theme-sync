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

/**
 * The preferences page. Shared by prefs.ts (gnome-extensions-app process) and
 * src/dev/prefsHost.ts (standalone gjs host), so it must not import resource:// modules.
 * `libadwaitaEnabled`: `settings.create_action('libadwaita-enabled')`. `nightLight`: gsd-color's settings
 * (null when not installed). Handlers on `settings`, `libadwaitaEnabled` and `nightLight` go into
 * `signals`; the caller disconnects them when the window closes.
 */
export function buildPage(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  libadwaitaEnabled: Gio.Action,
  nightLight: Gio.Settings | null,
  signals: SignalConnections,
): Adw.PreferencesPage {
  const d: PageDeps = { settings, catalog, status, libadwaitaEnabled, nightLight, signals };
  installStyle();
  const page = new Adw.PreferencesPage({ title: 'Themes', icon_name: 'applications-graphics-symbolic' });
  page.banner = userThemesBanner(d);

  page.add(nightLightGroup(settings, nightLight, status, signals));

  const view = newModeView(status);
  page.add(modeSwitcherGroup(status, view));
  for (const group of perModeGroups(settings, catalog, view, signals)) page.add(group);
  page.add(libadwaitaGroup(settings, catalog, status, libadwaitaEnabled, view, signals));
  page.add(wallpaperGroup(status, view));
  return page;
}

/** What the page's groups bind to; see `buildPage`. */
export interface PageDeps {
  settings: Gio.Settings;
  catalog: Catalog;
  status: PrefsStatus;
  libadwaitaEnabled: Gio.Action;
  nightLight: Gio.Settings | null;
  signals: SignalConnections;
}

/** One mode is edited at a time, picked with the toggle group(s); it starts on the system mode. */
export function newModeView(status: PrefsStatus): ModeView {
  const view = new ModeView();
  view.mode = status.snapshot().mode;
  return view;
}

/**
 * Adds the page to `window` with its own `SignalConnections`. On `close-request`, and when
 * building the page throws, disconnects the page's handlers and calls `release` (which must drop
 * `status`'s subscribers). After that the window, the page and its widgets can be collected.
 */
export function addPage(
  window: Adw.PreferencesWindow,
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  nightLight: Gio.Settings | null,
  release: () => void,
): void {
  const signals = new SignalConnections();
  try {
    window.add(buildPage(settings, catalog, status, settings.create_action(LIBADWAITA_ENABLED_KEY), nightLight, signals));
  } catch (e) {
    signals.disconnectAll();
    release();
    throw e;
  }
  window.connect('close-request', () => {
    signals.disconnectAll();
    release();
    return false;
  });
}

const BANNER_TITLE: Record<Exclude<UserThemesBannerKind, 'hidden'>, string> = {
  'not-installed': 'Shell themes need the User Themes extension, which is not installed',
  failed: 'User Themes failed to load',
  disabled: 'Shell themes need the User Themes extension',
  'not-running': 'User Themes is enabled but not running',
};

/** Shown while the shell target is on and User Themes is not ACTIVE (`userThemesBannerKind`). */
export function userThemesBanner({ settings, status, signals }: PageDeps): Adw.Banner {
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
