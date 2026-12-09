import GObject from 'gi://GObject';
import type Gtk from 'gi://Gtk?version=4.0';
import type { Mode } from '../lib/scheme.js';

/**
 * The mode the page is editing, set by the Light/Dark toggle. `mode` is a GObject property;
 * widgets that depend on it `watch()` it. Lifetime: only JS references keep a ModeView alive
 * (nothing in GTK owns it, and a GBinding holds weak refs), so a ModeView referenced only by
 * `bind_property` bindings is collected and stops notifying. The toggle group's
 * `notify::active-name` handler (`modeToggle`, one per toggle) holds it for the page's lifetime; anything
 * else that drives it must hold it the same way.
 */
export const ModeView = GObject.registerClass(
  {
    Properties: {
      mode: GObject.ParamSpec.string('mode', 'Mode', 'Light or dark', GObject.ParamFlags.READWRITE, 'light'),
    },
  },
  class ModeView extends GObject.Object {
    private current: Mode = 'light';

    get mode(): Mode {
      return this.current;
    }

    set mode(mode: Mode) {
      if (mode === this.current) return;
      this.current = mode;
      this.notify('mode');
    }

    /** Calls `fn` now and on every change. */
    watch(fn: (mode: Mode) => void): void {
      this.connect('notify::mode', () => fn(this.mode));
      fn(this.mode);
    }
  },
);
export type ModeView = InstanceType<typeof ModeView>;

/** Shows each widget only while `view` is on its mode. */
export function showForMode(view: ModeView, widgets: { mode: Mode; widget: Gtk.Widget }[]): void {
  view.watch((m) => {
    for (const { mode, widget } of widgets) widget.visible = mode === m;
  });
}
