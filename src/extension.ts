import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { ThemeSync } from './runtime/themeSync.js';

export default class UserThemeSyncExtension extends Extension {
  private sync: ThemeSync | null = null;

  enable(): void {
    this.sync = new ThemeSync(this.getSettings());
    this.sync.start();
  }

  disable(): void {
    this.sync?.stop();
    this.sync = null;
  }
}
