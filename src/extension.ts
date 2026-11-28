import type Gio from 'gi://Gio';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

export default class UserThemeSyncExtension extends Extension {
  private settings: Gio.Settings | null = null;

  enable(): void {
    this.settings = this.getSettings();
  }

  disable(): void {
    this.settings = null;
  }
}
