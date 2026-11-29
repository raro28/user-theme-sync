import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { NightLightFollow } from './runtime/nightLightFollow.js';
import { ThemeSync } from './runtime/themeSync.js';

export default class UserThemeSyncExtension extends Extension {
  private sync: ThemeSync | null = null;
  private follow: NightLightFollow | null = null;

  enable(): void {
    const settings = this.getSettings();
    this.sync = new ThemeSync(settings);
    this.sync.start();
    this.follow = new NightLightFollow(settings);
    this.follow.start();
  }

  disable(): void {
    this.follow?.stop();
    this.follow = null;
    this.sync?.stop();
    this.sync = null;
  }
}
