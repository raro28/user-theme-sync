import type Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import type { SignalConnections } from '../adapters/signals.js';
import type { ThemeInfo } from '../lib/catalog.js';

type Selectable = Adw.ComboRow;

/** Expression for type-to-search over a Gtk.StringList model. */
export function nameExpression(): Gtk.Expression {
  return Gtk.PropertyExpression.new(Gtk.StringObject.$gtype, null, 'string');
}

/**
 * Two-way binding between a string settings key (theme id) and a widget's model and `selected`
 * index. `items(value)` lists the choices for the key's value and must include it; the model is
 * rebuilt when that list changes. Only a user selection writes the key.
 */
export function bindThemeKey(
  settings: Gio.Settings,
  key: string,
  widget: Selectable,
  items: (value: string) => ThemeInfo[],
  signals: SignalConnections,
): void {
  // One model per row, edited in place: replacing a ComboRow's model while it emits
  // notify::selected (a pick writes the key, whose handler rebuilds the items) crashed gjs.
  const model = new Gtk.StringList();
  widget.model = model;
  let ids: string[] = [];
  let pulling = false;
  const pull = () => {
    const value = settings.get_string(key);
    const themes = items(value);
    pulling = true;
    try {
      const next = themes.map((t) => t.id);
      let head = 0;
      while (head < ids.length && head < next.length && ids[head] === next[head]) head++;
      let tail = 0;
      while (tail < ids.length - head && tail < next.length - head && ids[ids.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
      if (head !== ids.length || head !== next.length) {
        model.splice(head, ids.length - head - tail, themes.slice(head, next.length - tail).map((t) => t.name));
        ids = next;
      }
      const i = ids.indexOf(value);
      const pos = i < 0 ? Gtk.INVALID_LIST_POSITION : i;
      if (widget.selected !== pos) widget.selected = pos;
    } finally {
      pulling = false;
    }
  };
  pull();
  signals.add(settings, settings.connect(`changed::${key}`, pull));
  (widget as GObject.Object).connect('notify::selected', () => {
    if (pulling) return;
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
