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

export function wallpaperGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    title: 'Wallpaper',
    description: 'Per-monitor wallpapers for each style are set in Mural.',
  });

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

  const row = new Adw.PreferencesRow({ activatable: false, focusable: false, child: content });
  group.add(row);

  const open = new Adw.ButtonRow({ title: 'Open Mural', end_icon_name: 'adw-external-link-symbolic' });
  open.connect('activated', () => status.openMural());
  group.add(open);

  view.watch((mode) => {
    for (const tile of tiles) tile.css_classes = ['uts-monitor', mode];
    hint.label = `${MODE_LABEL[mode]} style wallpapers. Mural's arrangement and picker will be embedded here.`;
  });
  return group;
}
