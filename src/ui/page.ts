import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';

/**
 * The preferences page. Shared by prefs.ts (gnome-extensions-app process) and
 * src/dev/prefsHost.ts (standalone gjs host), so it must not import resource:// modules.
 */
export function buildPage(settings: Gio.Settings): Adw.PreferencesPage {
  const page = new Adw.PreferencesPage({ title: 'Themes', icon_name: 'applications-graphics-symbolic' });
  const group = new Adw.PreferencesGroup({ title: 'User Theme Sync' });
  group.add(new Adw.ActionRow({ title: 'Placeholder', subtitle: settings.schema_id }));
  page.add(group);
  return page;
}
