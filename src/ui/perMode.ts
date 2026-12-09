import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { SignalConnections } from '../adapters/signals.js';
import type { Catalog } from '../lib/catalog.js';
import { themeChoices } from '../lib/choices.js';
import { MODES, type Mode } from '../lib/scheme.js';
import { settingsKey } from '../lib/targets.js';
import { bindThemeKey, nameExpression } from './bind.js';
import { showForMode, type ModeView } from './modeView.js';
import { MODE_ICON, MODE_LABEL, TARGETS, type TargetMeta } from './targets.js';
import type { PrefsStatus } from './types.js';

/** `modeToggle` as the only child of a group. */
export function modeSwitcherGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup();
  group.add(modeToggle(status, view));
  return group;
}

/**
 * Light/Dark toggle group selecting the mode being edited; the system mode is badged. Several
 * toggles may drive one `view`; each follows it.
 */
export function modeToggle(status: PrefsStatus, view: ModeView): Adw.ToggleGroup {
  const toggles = new Adw.ToggleGroup({ halign: Gtk.Align.CENTER, homogeneous: true });
  toggles.add_css_class('round');
  const badges = new Map<Mode, Gtk.Label>();
  for (const mode of MODES) {
    const box = new Gtk.Box({ spacing: 6, halign: Gtk.Align.CENTER });
    box.append(new Gtk.Image({ icon_name: MODE_ICON[mode] }));
    box.append(new Gtk.Label({ label: MODE_LABEL[mode] }));
    const badge = new Gtk.Label({ label: 'Now', valign: Gtk.Align.CENTER, css_classes: ['uts-badge'] });
    box.append(badge);
    badges.set(mode, badge);
    toggles.add(new Adw.Toggle({ name: mode, child: box, tooltip: `Edit ${MODE_LABEL[mode].toLowerCase()} style themes` }));
  }
  const syncBadges = () => {
    const now = status.snapshot().mode;
    for (const [mode, badge] of badges) badge.visible = mode === now;
  };
  syncBadges();
  status.subscribe(syncBadges);
  // No bind_property: a GBinding holds weak refs, so a ModeView held only by bindings is collected
  // and the toggle stops driving the page. This handler on `toggles` (owned by the page) holds `view`.
  view.watch((mode) => {
    if (toggles.active_name !== mode) toggles.active_name = mode;
  });
  toggles.connect('notify::active-name', () => {
    const name = toggles.active_name;
    if (name === 'light' || name === 'dark') view.mode = name;
  });
  return toggles;
}

/** One group per mode, only the viewed one visible. */
export function perModeGroups(
  settings: Gio.Settings,
  catalog: Catalog,
  view: ModeView,
  signals: SignalConnections,
): Adw.PreferencesGroup[] {
  const groups = MODES.map((mode) => ({ mode, widget: themeGroup(settings, catalog, mode, signals) }));
  showForMode(view, groups);
  return groups.map((g) => g.widget);
}

function themeGroup(settings: Gio.Settings, catalog: Catalog, mode: Mode, signals: SignalConnections): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    title: 'Themes',
    description: `Applied while the system style is ${MODE_LABEL[mode].toLowerCase()}.`,
  });
  for (const t of TARGETS) group.add(themeRow(settings, catalog, t, mode, signals));
  return group;
}

// Own function: the row's handler closes over this scope, which must not hold the row's group.
function themeRow(settings: Gio.Settings, catalog: Catalog, t: TargetMeta, mode: Mode, signals: SignalConnections): Adw.ComboRow {
  const themes = catalog.list(t.id);
  const row = new Adw.ComboRow({
    title: t.title,
    subtitle: t.subtitle,
    enable_search: themes.length > 8,
    expression: nameExpression(),
  });
  bindThemeKey(settings, settingsKey(t.id, mode), row, (value) => themeChoices(t.id, themes, value), signals);
  const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER, tooltip_text: `Switch ${t.title.toLowerCase()} with the style` });
  settings.bind(settingsKey(t.id, 'enabled'), sw, 'active', Gio.SettingsBindFlags.DEFAULT);
  row.add_suffix(sw);
  return row;
}
