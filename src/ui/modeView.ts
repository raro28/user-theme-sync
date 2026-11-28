import type { Mode } from '../lib/scheme.js';

/** The mode the page is currently presenting; widgets that depend on it subscribe here. */
export class ModeView {
  private listeners: ((mode: Mode) => void)[] = [];

  constructor(private current: Mode) {}

  get mode(): Mode {
    return this.current;
  }

  set(mode: Mode): void {
    if (mode === this.current) return;
    this.current = mode;
    for (const l of this.listeners) l(mode);
  }

  /** Calls `fn` now and on every change. */
  watch(fn: (mode: Mode) => void): void {
    this.listeners.push(fn);
    fn(this.current);
  }
}
