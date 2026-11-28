import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { Mode } from '../lib/scheme.js';
import { bindBoolAction } from './bind.js';
import type { ModeView } from './modeView.js';
import { MODE_ICON, MODE_LABEL, MODES, modeKey, targetMeta } from './targets.js';
import type { Catalog, PageOptions, PrefsStatus } from './types.js';

/**
 * Opt-in libadwaita override following the Legacy apps theme. Variant A lists both modes;
 * variant B only the viewed one.
 */
export function libadwaitaGroup(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  options: PageOptions,
  view: ModeView,
): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({ title: 'libadwaita apps' });
  const toggle = new Adw.SwitchRow({
    title: 'Theme libadwaita apps',
    subtitle: 'Uses the Legacy apps theme. Only themes that ship GTK 4 styles support it.',
  });
  bindBoolAction(toggle, options.libadwaitaEnabled);
  group.add(toggle);

  const conflict = new Adw.ActionRow({
    title: 'Custom GTK 4 stylesheet present',
    use_markup: false,
    css_classes: ['warning'],
  });
  conflict.add_prefix(new Gtk.Image({ icon_name: 'dialog-warning-symbolic' }));
  group.add(conflict);

  const gtk = targetMeta('gtk');
  const support = MODES.map((mode) => {
    const row = supportRow(settings, catalog, mode, modeKey(gtk, mode));
    group.add(row);
    return { mode, row };
  });

  const syncStatus = () => {
    const path = status.snapshot().libadwaitaConflict;
    conflict.visible = path !== null;
    conflict.subtitle = path === null ? '' : `${path} is not managed by this extension. Move it away to use the override.`;
    if (options.libadwaitaEnabled) toggle.sensitive = path === null;
  };
  syncStatus();
  status.subscribe(syncStatus);

  if (options.variant === 'b') {
    view.watch((m) => {
      for (const { mode, row } of support) row.visible = mode === m;
    });
  }
  return group;
}

function supportRow(settings: Gio.Settings, catalog: Catalog, mode: Mode, key: string): Adw.ActionRow {
  const row = new Adw.ActionRow({ subtitle: `${MODE_LABEL[mode]} style · Legacy apps theme`, use_markup: false });
  row.add_prefix(new Gtk.Image({ icon_name: MODE_ICON[mode] }));
  const state = new Gtk.Box({ spacing: 6, valign: Gtk.Align.CENTER });
  const icon = new Gtk.Image();
  const label = new Gtk.Label();
  state.append(label);
  state.append(icon);
  row.add_suffix(state);

  const sync = () => {
    const id = settings.get_string(key);
    const theme = catalog.list('gtk').find((t) => t.id === id);
    row.title = theme?.name ?? (id || 'No theme chosen');
    const ok = theme?.libadwaita === true;
    label.label = ok ? 'Supported' : 'No GTK 4 styles';
    icon.icon_name = ok ? 'object-select-symbolic' : 'dialog-warning-symbolic';
    state.css_classes = [ok ? 'success' : 'dim-label'];
  };
  sync();
  settings.connect(`changed::${key}`, sync);
  return row;
}
