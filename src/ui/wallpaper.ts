import Adw from 'gi://Adw';
import { WallpaperEditor } from 'mural';
import type { ModeView } from './modeView.js';
import { MODE_LABEL } from './targets.js';
import type { PrefsStatus } from './types.js';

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

export function wallpaperGroup(status: PrefsStatus, view: ModeView): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({ title: 'Wallpaper' });
  view.watch((mode) => {
    group.description = `Applied by Per-Monitor Wallpaper while the system style is ${MODE_LABEL[mode].toLowerCase()}.`;
  });
  group.add(wallpaperEditor(view));

  // Only while the Mural app is installed.
  const open = new Adw.ButtonRow({ title: 'Open Mural', end_icon_name: 'adw-external-link-symbolic' });
  open.connect('activated', () => status.openMural());
  const sync = () => {
    open.visible = status.snapshot().muralInstalled;
  };
  sync();
  status.subscribe(sync);
  group.add(open);
  return group;
}
