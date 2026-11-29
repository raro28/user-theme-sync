import Gio from 'gi://Gio';
import { enableNightLight, NightLightWatch } from '../adapters/nightLight.js';
import { currentMode } from '../adapters/settings.js';
import { SignalConnections } from '../adapters/signals.js';
import { FOLLOW_NIGHT_LIGHT_KEY, schemeForNightLight } from '../lib/nightLight.js';
import { COLOR_SCHEME_KEY, INTERFACE_SCHEMA } from '../lib/targets.js';

const TAG = '[user-theme-sync]';

/**
 * While `follow-night-light` is on: sets color-scheme to prefer-dark while gsd-color's
 * `NightLightActive` is true and to default while it is false. It writes when the extension
 * starts or the switch is turned on (the current state) and at each `NightLightActive`
 * transition, so a color-scheme change by hand stays until the next transition. Nothing is
 * written while gsd-color is not on the bus; its appearance applies the current state. Turning
 * the switch on also sets `night-light-enabled` true; turning it off changes nothing in Night Light.
 * `stop()` disconnects every handler and the D-Bus proxy.
 */
export class NightLightFollow {
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly signals = new SignalConnections();
  private watch: NightLightWatch | null = null;
  /** The last `NightLightActive` applied; null before the first one and while gsd-color is absent. */
  private applied: boolean | null = null;

  constructor(private readonly settings: Gio.Settings) {}

  start(): void {
    this.signals.add(this.settings, this.settings.connect(`changed::${FOLLOW_NIGHT_LIGHT_KEY}`, () => {
      if (this.settings.get_boolean(FOLLOW_NIGHT_LIGHT_KEY)) this.engage(true);
      else this.disengage();
    }));
    if (this.settings.get_boolean(FOLLOW_NIGHT_LIGHT_KEY)) this.engage(false);
  }

  stop(): void {
    this.signals.disconnectAll();
    this.disengage();
  }

  private engage(turnOnNightLight: boolean): void {
    if (this.watch) return;
    if (turnOnNightLight) {
      const result = enableNightLight();
      if (result === 'no-schema') console.warn(`${TAG} night light: schema org.gnome.settings-daemon.plugins.color not installed; cannot turn Night Light on`);
      else if (result === 'enabled') console.log(`${TAG} night light: night-light-enabled=true`);
    }
    console.log(`${TAG} night light: following`);
    this.watch = new NightLightWatch(() => this.onChange());
  }

  private disengage(): void {
    if (!this.watch) return;
    this.watch.destroy();
    this.watch = null;
    this.applied = null;
    console.log(`${TAG} night light: stopped following`);
  }

  /** Writes on the first known state and on each `NightLightActive` transition, not on other property changes. */
  private onChange(): void {
    const active = this.watch?.active() ?? null;
    if (active === null || active === this.applied) {
      if (active === null) this.applied = null;
      return;
    }
    this.applied = active;
    const scheme = schemeForNightLight(active, currentMode(this.iface));
    if (scheme === null) return;
    console.log(`${TAG} night light: ${active ? 'on' : 'off'}, ${COLOR_SCHEME_KEY}=${scheme}`);
    this.iface.set_string(COLOR_SCHEME_KEY, scheme);
  }
}
