import GObject from 'gi://GObject';
import type { Mode } from '../lib/scheme.js';

/**
 * The mode the page is editing, set by the Light/Dark toggle. `mode` is a GObject property:
 * widgets that depend on it either `bind_property('mode', ...)` it or `watch()` it.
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
