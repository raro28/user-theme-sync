import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import { WallpaperEditor } from 'mural';
import type { StatusSnapshot } from '../adapters/status.js';
import { extensionProblem, type ExtensionProblem } from '../lib/extensions.js';
import type { ModeView } from './modeView.js';
import { MODE_LABEL } from './targets.js';
import { launchOrToast } from './toast.js';
import type { PrefsStatus } from './types.js';

// One function per row: a row's handler closes over the scope it was created in, and a scope that
// holds the row's group keeps the group alive after the window closes.

const CONFIG = '~/.config/per-monitor-wallpaper/config.json';

const HINT_TITLE: Record<Exclude<ExtensionProblem, 'ok'>, string> = {
  'not-installed': 'Per-Monitor Wallpaper is not installed',
  failed: 'Per-Monitor Wallpaper failed to load',
  disabled: 'Per-Monitor Wallpaper is not enabled',
  'not-running': 'Per-Monitor Wallpaper is enabled but not running',
};

export function wallpaperGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({ title: 'Wallpaper' });
  describe(group, status, view);
  group.add(editorSection(status, view));
  return group;
}

/** Names Per-Monitor Wallpaper as applying the viewed mode's wallpapers only while it runs. */
function describe(group: Adw.PreferencesGroup, status: PrefsStatus, view: ModeView): void {
  const sync = () => {
    const style = MODE_LABEL[view.mode].toLowerCase();
    group.description = extensionProblem(status.snapshot().perMonitorWallpaper) === 'ok'
      ? `Applied by Per-Monitor Wallpaper while the system style is ${style}.`
      : `Wallpapers for the ${style} style.`;
  };
  view.watch(sync);
  status.subscribe(sync);
}

/** Per-Monitor Wallpaper, which applies the wallpapers, is not running: the row's title says why. */
function extensionHint(status: PrefsStatus): Adw.ActionRow {
  const row = new Adw.ActionRow({
    subtitle: `It applies the wallpapers picked here. They are saved to ${CONFIG}.`,
    use_markup: false,
    css_classes: ['warning'],
  });
  row.add_prefix(new Gtk.Image({ icon_name: 'dialog-warning-symbolic' }));
  const sync = () => {
    const problem = extensionProblem(status.snapshot().perMonitorWallpaper);
    if (problem !== 'ok') row.title = HINT_TITLE[problem];
  };
  sync();
  status.subscribe(sync);
  return row;
}

/**
 * The hint, the editor and the Open Mural row as one plain child of the group. The editor draws
 * its own boxed list (Default Wallpaper), so it is not wrapped in a row of the group's list, and
 * each row gets its own boxed list that hides with it (an empty group list draws a line).
 */
function editorSection(status: PrefsStatus, view: ModeView): Gtk.Box {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12 });
  box.append(boxedList(extensionHint(status), status, hintShown));
  box.append(wallpaperEditor(view));
  box.append(boxedList(openMuralRow(status), status, muralShown));
  return box;
}

const hintShown = (s: StatusSnapshot) => extensionProblem(s.perMonitorWallpaper) !== 'ok';
const muralShown = (s: StatusSnapshot) => s.muralInstalled;

/** `row` in a boxed list that is shown while `shown` holds. */
function boxedList(row: Gtk.ListBoxRow, status: PrefsStatus, shown: (snapshot: StatusSnapshot) => boolean): Gtk.ListBox {
  const list = new Gtk.ListBox({ selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list'] });
  list.append(row);
  const sync = () => {
    list.visible = shown(status.snapshot());
  };
  sync();
  status.subscribe(sync);
  return list;
}

/**
 * Mural's WallpaperEditor for the mode `view` presents; the page's toggle drives it.
 * `watch()`, not `bind_property` (see ModeView's lifetime note): the handler on `view` holds the
 * editor, the parent box holds the widget.
 */
function wallpaperEditor(view: ModeView): WallpaperEditor {
  const editor = new WallpaperEditor({ mode: view.mode, show_mode_toggle: false });
  view.watch((mode) => {
    editor.mode = mode;
  });
  return editor;
}

/** Opens the Mural app. */
function openMuralRow(status: PrefsStatus): Adw.ButtonRow {
  const open = new Adw.ButtonRow({ title: 'Open Mural', end_icon_name: 'adw-external-link-symbolic' });
  open.connect('activated', () => launchOrToast(open, 'Mural', () => status.openMural(open.get_display().get_app_launch_context())));
  return open;
}
