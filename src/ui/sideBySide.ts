import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import { bindThemeKey, checkLabelFactory, iconLabelFactory, nameExpression, themeModel } from './bind.js';
import { MODE_ICON, MODE_LABEL, MODES, TARGETS, enabledKey, modeKey } from './targets.js';
import type { Catalog } from './types.js';

/** Variant A: one row per target with a light and a dark dropdown and an enable switch. */
export function sideBySideGroup(settings: Gio.Settings, catalog: Catalog): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    title: 'Themes',
    description: 'Applied when the system style switches between light and dark.',
  });
  for (const t of TARGETS) {
    const themes = catalog.list(t.id);
    const row = new Adw.ActionRow({ title: t.title, subtitle: t.subtitle });
    const pickers = new Gtk.Box({ spacing: 6, valign: Gtk.Align.CENTER });
    for (const mode of MODES) {
      const dd = new Gtk.DropDown({
        model: themeModel(themes),
        enable_search: themes.length > 8,
        expression: nameExpression(),
      });
      // Names are ellipsized to keep the columns aligned; the tooltip carries the full one.
      const tip = () => {
        const name = themes[dd.selected]?.name ?? 'none';
        dd.tooltip_text = `${MODE_LABEL[mode]} style: ${name}`;
      };
      dd.connect('notify::selected', tip);
      tip();
      // After construction: setting `expression` installs the default factory over a constructor one.
      dd.factory = iconLabelFactory(MODE_ICON[mode], 11);
      dd.list_factory = checkLabelFactory();
      bindThemeKey(settings, modeKey(t, mode), dd, themes);
      pickers.append(dd);
    }
    const sw = new Gtk.Switch({ valign: Gtk.Align.CENTER, tooltip_text: `Switch ${t.title.toLowerCase()} with the style` });
    settings.bind(enabledKey(t), sw, 'active', Gio.SettingsBindFlags.DEFAULT);
    settings.bind(enabledKey(t), pickers, 'sensitive', Gio.SettingsBindFlags.GET);
    row.add_suffix(pickers);
    row.add_suffix(sw);
    group.add(row);
  }
  return group;
}
