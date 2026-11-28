import type Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { SignalConnections } from '../adapters/signals.js';
import type { ThemeInfo } from '../lib/catalog.js';

type Selectable = Adw.ComboRow;

export function themeModel(themes: ThemeInfo[]): Gtk.StringList {
  return Gtk.StringList.new(themes.map((t) => t.name));
}

/** Expression for type-to-search over a Gtk.StringList model. */
export function nameExpression(): Gtk.Expression {
  return Gtk.PropertyExpression.new(Gtk.StringObject.$gtype, null, 'string');
}

/** Two-way binding between a string settings key (theme id) and a widget's `selected` index. */
export function bindThemeKey(
  settings: Gio.Settings,
  key: string,
  widget: Selectable,
  themes: ThemeInfo[],
  signals: SignalConnections,
): void {
  const ids = themes.map((t) => t.id);
  const pull = () => {
    const i = ids.indexOf(settings.get_string(key));
    const pos = i < 0 ? Gtk.INVALID_LIST_POSITION : i;
    if (widget.selected !== pos) widget.selected = pos;
  };
  pull();
  signals.add(settings, settings.connect(`changed::${key}`, pull));
  (widget as GObject.Object).connect('notify::selected', () => {
    const id = ids[widget.selected];
    if (id !== undefined && id !== settings.get_string(key)) settings.set_string(key, id);
  });
}

/** Two-way binding between a boolean Gio.Action's state and a switch row. */
export function bindBoolAction(row: Adw.SwitchRow, action: Gio.Action, signals: SignalConnections): void {
  const pull = () => {
    const v = action.state?.get_boolean() ?? false;
    if (row.active !== v) row.active = v;
  };
  pull();
  signals.add(action, action.connect('notify::state', pull));
  row.connect('notify::active', () => {
    if (row.active !== (action.state?.get_boolean() ?? false)) action.change_state(GLib.Variant.new_boolean(row.active));
  });
}
