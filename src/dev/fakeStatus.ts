import type { PrefsStatus, StatusSnapshot } from '../ui/types.js';

/** Mutable status for the dev host; the host's mock menu flips its fields. */
export class FakeStatus implements PrefsStatus {
  private listeners: (() => void)[] = [];

  /** Called with a message when the page triggers an action that has no real effect here. */
  notify: (message: string) => void = () => {};

  constructor(private state: StatusSnapshot) {}

  snapshot(): StatusSnapshot {
    return { ...this.state };
  }

  subscribe(onChange: () => void): void {
    this.listeners.push(onChange);
  }

  update(patch: Partial<StatusSnapshot>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  enableUserThemes(): void {
    this.update({ userThemesEnabled: true });
    this.notify('Fake: User Themes enabled');
  }

  openMural(): void {
    this.notify('Fake: would launch Mural');
  }
}
