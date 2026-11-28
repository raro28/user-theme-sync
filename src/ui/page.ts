import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import { libadwaitaGroup } from './libadwaita.js';
import { modeSwitcherGroup, perModeGroups } from './perMode.js';
import { sideBySideGroup } from './sideBySide.js';
import { installStyle } from './style.js';
import { enabledKey, targetMeta } from './targets.js';
import type { Catalog, PageOptions, PrefsStatus } from './types.js';
import { ModeView } from './modeView.js';
import { wallpaperGroup } from './wallpaper.js';

/**
 * The preferences page. Shared by prefs.ts (gnome-extensions-app process) and
 * src/dev/prefsHost.ts (standalone gjs host), so it must not import resource:// modules.
 */
export function buildPage(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  options: PageOptions = { variant: 'a' },
): Adw.PreferencesPage {
  installStyle();
  const page = new Adw.PreferencesPage({ title: 'Themes', icon_name: 'applications-graphics-symbolic' });
  page.banner = userThemesBanner(settings, status);

  // Variant A shows both modes at once; the mode-dependent parts follow the system mode.
  // Variant B edits one mode, picked with a toggle group that starts on the system mode.
  const view = new ModeView(status.snapshot().mode);
  if (options.variant === 'a') {
    status.subscribe(() => view.set(status.snapshot().mode));
    page.add(sideBySideGroup(settings, catalog));
  } else {
    page.add(modeSwitcherGroup(status, view));
    for (const group of perModeGroups(settings, catalog, view)) page.add(group);
  }
  page.add(libadwaitaGroup(settings, catalog, status, options, view));
  page.add(wallpaperGroup(status, view));
  return page;
}

/** Shown while the shell target is on and User Themes is not enabled. */
function userThemesBanner(settings: Gio.Settings, status: PrefsStatus): Adw.Banner {
  const key = enabledKey(targetMeta('shell'));
  const banner = new Adw.Banner({
    title: 'Shell themes need the User Themes extension',
    button_label: 'Enable',
  });
  const sync = () => {
    banner.revealed = settings.get_boolean(key) && !status.snapshot().userThemesEnabled;
  };
  sync();
  settings.connect(`changed::${key}`, sync);
  status.subscribe(sync);
  banner.connect('button-clicked', () => status.enableUserThemes());
  return banner;
}
