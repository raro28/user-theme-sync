import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import type { ModeView } from './modeView.js';
import { MODE_LABEL } from './targets.js';
import type { PrefsStatus } from './types.js';

// Placeholder: Mural's monitor arrangement and picker widget will replace the drawn tiles.
const MONITORS = [
  { label: '1', width: 176, height: 99 },
  { label: '2', width: 128, height: 80 },
];

/**
 * The wallpaper editor for the mode `view` presents. Swapping in Mural's WallpaperEditor
 * (`show-mode-toggle=false`) replaces this function's body with:
 *   const editor = new WallpaperEditor({ show_mode_toggle: false });
 *   view.bind_property('mode', editor, 'mode', GObject.BindingFlags.SYNC_CREATE);
 *   return editor;
 */
function wallpaperEditor(view: ModeView): Gtk.Widget {
  const content = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12, margin_bottom: 12 });
  const arrangement = new Gtk.Box({ spacing: 10, halign: Gtk.Align.CENTER, css_classes: ['uts-arrangement'] });
  const tiles = MONITORS.map((m) => {
    const tile = new Gtk.Box({ valign: Gtk.Align.END, css_classes: ['uts-monitor'] });
    tile.set_size_request(m.width, m.height);
    tile.append(new Gtk.Label({ label: m.label, halign: Gtk.Align.START, valign: Gtk.Align.START }));
    arrangement.append(tile);
    return tile;
  });
  const hint = new Gtk.Label({ css_classes: ['dim-label', 'caption'], wrap: true, justify: Gtk.Justification.CENTER });
  content.append(arrangement);
  content.append(hint);

  view.watch((mode) => {
    for (const tile of tiles) tile.css_classes = ['uts-monitor', mode];
    hint.label = `${MODE_LABEL[mode]} style wallpapers. Mural's arrangement and picker will be embedded here.`;
  });
  return new Adw.PreferencesRow({ activatable: false, focusable: false, child: content });
}

export function wallpaperGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    title: 'Wallpaper',
    description: 'Per-monitor wallpapers for each style are set in Mural.',
  });
  group.add(wallpaperEditor(view));

  const open = new Adw.ButtonRow({ title: 'Open Mural', end_icon_name: 'adw-external-link-symbolic' });
  open.connect('activated', () => status.openMural());
  group.add(open);
  return group;
}
