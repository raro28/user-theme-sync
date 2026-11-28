import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { Mode } from '../lib/scheme.js';
import { bindThemeKey, nameExpression, themeModel } from './bind.js';
import type { ModeView } from './modeView.js';
import { MODE_ICON, MODE_LABEL, MODES, TARGETS, enabledKey, modeKey } from './targets.js';
import type { Catalog, PrefsStatus } from './types.js';

/** Variant B: Light/Dark toggle group selecting the mode being edited; the system mode is badged. */
export function modeSwitcherGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup();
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
  toggles.active_name = view.mode;
  toggles.connect('notify::active-name', () => view.set(toggles.active_name as Mode));
  group.add(toggles);
  return group;
}

/** Variant B: one group per mode, only the viewed one visible. */
export function perModeGroups(settings: Gio.Settings, catalog: Catalog, view: ModeView): Adw.PreferencesGroup[] {
  const groups = MODES.map((mode) => {
    const group = new Adw.PreferencesGroup({
      title: 'Themes',
      description: `Applied while the system style is ${MODE_LABEL[mode].toLowerCase()}.`,
    });
    for (const t of TARGETS) {
      const themes = catalog.list(t.id);
      const row = new Adw.ComboRow({
        title: t.title,
        subtitle: t.subtitle,
        model: themeModel(themes),
        enable_search: themes.length > 8,
        expression: nameExpression(),
      });
      bindThemeKey(settings, modeKey(t, mode), row, themes);
      const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER, tooltip_text: `Switch ${t.title.toLowerCase()} with the style` });
      settings.bind(enabledKey(t), sw, 'active', Gio.SettingsBindFlags.DEFAULT);
      row.add_suffix(sw);
      group.add(row);
    }
    return { mode, group };
  });
  view.watch((m) => {
    for (const { mode, group } of groups) group.visible = mode === m;
  });
  return groups.map((g) => g.group);
}
