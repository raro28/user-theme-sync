import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { SignalConnections } from '../adapters/signals.js';
import type { Catalog } from '../lib/catalog.js';
import type { Mode } from '../lib/scheme.js';
import { settingsKey } from '../lib/targets.js';
import { bindBoolAction } from './bind.js';
import type { ModeView } from './modeView.js';
import { MODE_ICON, MODE_LABEL, MODES } from './targets.js';
import type { PrefsStatus } from './types.js';

const GTK4_CONFIG = '~/.config/gtk-4.0';

/**
 * Opt-in libadwaita override following each mode's Legacy apps theme; shows the Legacy apps
 * theme of the mode being edited.
 */
export function libadwaitaGroup(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  libadwaitaEnabled: Gio.Action,
  view: ModeView,
  signals: SignalConnections,
): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    title: 'libadwaita apps',
    description: 'Only themes that ship GTK 4 styles work. Dark styling comes only from the theme '
      + 'chosen for Dark mode, so pick a dark variant there.',
  });
  const toggle = new Adw.SwitchRow({
    title: 'Theme libadwaita apps',
    subtitle: 'Uses each mode’s Legacy apps theme, also while the Legacy apps switch is off. '
      + 'Restart apps to apply.',
  });
  bindBoolAction(toggle, libadwaitaEnabled, signals);
  group.add(toggle);

  const conflict = new Adw.ActionRow({
    title: `Files in ${GTK4_CONFIG} not made by this extension`,
    use_markup: false,
    css_classes: ['warning'],
  });
  conflict.add_prefix(new Gtk.Image({ icon_name: 'dialog-warning-symbolic' }));
  group.add(conflict);

  const error = new Adw.ActionRow({
    title: `Links in ${GTK4_CONFIG} cannot be updated`,
    use_markup: false,
    css_classes: ['error'],
  });
  error.add_prefix(new Gtk.Image({ icon_name: 'dialog-error-symbolic' }));
  group.add(error);

  const support = MODES.map((mode) => {
    const row = supportRow(settings, catalog, status, mode, settingsKey('gtk', mode), signals);
    group.add(row);
    return { mode, row };
  });

  const syncStatus = () => {
    const { status: link, conflicts, error: message } = status.snapshot().libadwaita;
    conflict.visible = link === 'conflict';
    conflict.subtitle = `${conflicts.map((c) => `${GTK4_CONFIG}/${c}`).join(', ')}. `
      + 'Move them away; nothing is linked until then.';
    error.visible = link === 'error';
    error.subtitle = message ?? '';
  };
  syncStatus();
  status.subscribe(syncStatus);

  view.watch((m) => {
    for (const { mode, row } of support) row.visible = mode === m;
  });
  return group;
}

/** The mode's Legacy apps theme and whether it ships GTK 4 styles; the active mode shows link state. */
function supportRow(
  settings: Gio.Settings,
  catalog: Catalog,
  status: PrefsStatus,
  mode: Mode,
  key: string,
  signals: SignalConnections,
): Adw.ActionRow {
  const row = new Adw.ActionRow({ use_markup: false });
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

    const snap = status.snapshot();
    const parts = [`${MODE_LABEL[mode]} style`];
    if (snap.mode === mode) parts.push(snap.libadwaita.status === 'linked' ? 'Active, restart apps to apply' : 'Active');
    row.subtitle = parts.join(' · ');
  };
  sync();
  signals.add(settings, settings.connect(`changed::${key}`, sync));
  status.subscribe(sync);
  return row;
}
