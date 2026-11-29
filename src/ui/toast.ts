import Adw from 'gi://Adw';
import type Gtk from 'gi://Gtk?version=4.0';

/** Runs `launch`; a failure shows a toast in the nearest Adw.ToastOverlay above `widget`. */
export function launchOrToast(widget: Gtk.Widget, app: string, launch: () => void): void {
  try {
    launch();
  } catch (e) {
    const overlay = widget.get_ancestor(Adw.ToastOverlay.$gtype) as Adw.ToastOverlay | null;
    overlay?.add_toast(new Adw.Toast({ title: `Cannot open ${app}: ${(e as Error)?.message ?? e}`, use_markup: false }));
  }
}
