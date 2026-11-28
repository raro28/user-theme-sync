import type Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Pango from 'gi://Pango';
import type { ThemeInfo } from './types.js';

type Selectable = Gtk.DropDown | Adw.ComboRow;

export function themeModel(themes: ThemeInfo[]): Gtk.StringList {
  return Gtk.StringList.new(themes.map((t) => t.name));
}

/** Expression for type-to-search over a Gtk.StringList model. */
export function nameExpression(): Gtk.Expression {
  return Gtk.PropertyExpression.new(Gtk.StringObject.$gtype, null, 'string');
}

/** Two-way binding between a string settings key (theme id) and a widget's `selected` index. */
export function bindThemeKey(settings: Gio.Settings, key: string, widget: Selectable, themes: ThemeInfo[]): void {
  const ids = themes.map((t) => t.id);
  const pull = () => {
    const i = ids.indexOf(settings.get_string(key));
    const pos = i < 0 ? Gtk.INVALID_LIST_POSITION : i;
    if (widget.selected !== pos) widget.selected = pos;
  };
  pull();
  settings.connect(`changed::${key}`, pull);
  (widget as GObject.Object).connect('notify::selected', () => {
    const id = ids[widget.selected];
    if (id !== undefined && id !== settings.get_string(key)) settings.set_string(key, id);
  });
}

/** Two-way binding between a boolean Gio.Action's state and a switch row. No action: insensitive. */
export function bindBoolAction(row: Adw.SwitchRow, action: Gio.Action | undefined): void {
  if (!action) {
    row.sensitive = false;
    return;
  }
  const pull = () => {
    const v = action.state?.get_boolean() ?? false;
    if (row.active !== v) row.active = v;
  };
  pull();
  action.connect('notify::state', pull);
  row.connect('notify::active', () => {
    if (row.active !== (action.state?.get_boolean() ?? false)) action.change_state(GLib.Variant.new_boolean(row.active));
  });
}

function asListItem(obj: GObject.Object): Gtk.ListItem {
  return obj as Gtk.ListItem;
}

/** Button face of a dropdown: mode icon and the selected name, fixed width so columns align. */
export function iconLabelFactory(iconName: string, chars: number): Gtk.ListItemFactory {
  const f = new Gtk.SignalListItemFactory();
  f.connect('setup', (_f, obj) => {
    const box = new Gtk.Box({ spacing: 6 });
    box.append(new Gtk.Image({ icon_name: iconName }));
    box.append(new Gtk.Label({ ellipsize: Pango.EllipsizeMode.END, width_chars: chars, max_width_chars: chars, xalign: 0 }));
    asListItem(obj).child = box;
  });
  f.connect('bind', (_f, obj) => {
    const li = asListItem(obj);
    const label = (li.child as Gtk.Box).get_last_child() as Gtk.Label;
    label.label = (li.item as Gtk.StringObject).string;
  });
  return f;
}

/** Popup rows: name and a check mark on the selected item. */
export function checkLabelFactory(): Gtk.ListItemFactory {
  const f = new Gtk.SignalListItemFactory();
  f.connect('setup', (_f, obj) => {
    const li = asListItem(obj);
    const box = new Gtk.Box({ spacing: 12 });
    box.append(new Gtk.Label({ hexpand: true, xalign: 0 }));
    const check = new Gtk.Image({ icon_name: 'object-select-symbolic' });
    li.bind_property('selected', check, 'visible', GObject.BindingFlags.SYNC_CREATE);
    box.append(check);
    li.child = box;
  });
  f.connect('bind', (_f, obj) => {
    const li = asListItem(obj);
    ((li.child as Gtk.Box).get_first_child() as Gtk.Label).label = (li.item as Gtk.StringObject).string;
  });
  return f;
}
