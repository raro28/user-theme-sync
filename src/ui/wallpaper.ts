import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import { WallpaperEditor } from 'mural';
import { extensionProblem, type ExtensionProblem } from '../lib/extensions.js';
import type { ModeView } from './modeView.js';
import { MODE_LABEL } from './targets.js';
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
  group.add(extensionHint(status));
  group.add(wallpaperEditor(view));
  group.add(openMuralRow(status));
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

/** Shown while Per-Monitor Wallpaper, which applies the wallpapers, is not running. */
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
    row.visible = problem !== 'ok';
  };
  sync();
  status.subscribe(sync);
  return row;
}

/**
 * Mural's WallpaperEditor for the mode `view` presents; the page's toggle drives it.
 * `watch()`, not `bind_property` (see ModeView's lifetime note): the handler on `view` holds the
 * editor, the row holds the editor's widget.
 */
function wallpaperEditor(view: ModeView): Adw.PreferencesRow {
  const editor = new WallpaperEditor({ mode: view.mode, show_mode_toggle: false, margin_top: 12, margin_bottom: 12 });
  view.watch((mode) => {
    editor.mode = mode;
  });
  return new Adw.PreferencesRow({ activatable: false, focusable: false, child: editor });
}

/** Shown while the Mural app is installed. */
function openMuralRow(status: PrefsStatus): Adw.ButtonRow {
  const open = new Adw.ButtonRow({ title: 'Open Mural', end_icon_name: 'adw-external-link-symbolic' });
  open.connect('activated', () => openMural(open, status));
  const sync = () => {
    open.visible = status.snapshot().muralInstalled;
  };
  sync();
  status.subscribe(sync);
  return open;
}

/** Launches Mural on `row`'s display; a failure shows a toast in the nearest Adw.ToastOverlay. */
function openMural(row: Gtk.Widget, status: PrefsStatus): void {
  try {
    status.openMural(row.get_display().get_app_launch_context());
  } catch (e) {
    const overlay = row.get_ancestor(Adw.ToastOverlay.$gtype) as Adw.ToastOverlay | null;
    overlay?.add_toast(new Adw.Toast({ title: `Cannot open Mural: ${(e as Error)?.message ?? e}`, use_markup: false }));
  }
}
