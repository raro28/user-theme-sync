import Gio from 'gi://Gio';
import {
  NIGHT_LIGHT_ENABLED_KEY, NIGHT_LIGHT_SCHEMA, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY, type NightLightKeys,
} from '../lib/nightLight.js';
import { lookupSchema } from './settings.js';
import { SignalConnections } from './signals.js';

const COLOR_BUS_NAME = 'org.gnome.SettingsDaemon.Color';
const COLOR_PATH = '/org/gnome/SettingsDaemon/Color';
const ACTIVE_PROPERTY = 'NightLightActive';

/** Sets gsd-color's `night-light-enabled` true; 'no-schema' when its schema is not installed. */
export function enableNightLight(): 'enabled' | 'already' | 'no-schema' {
  const settings = nightLightSettings();
  if (!settings) return 'no-schema';
  if (settings.get_boolean(NIGHT_LIGHT_ENABLED_KEY)) return 'already';
  settings.set_boolean(NIGHT_LIGHT_ENABLED_KEY, true);
  return 'enabled';
}

/**
 * gsd-color's `NightLightActive` on the session bus, read from a proxy that never starts the
 * service. `active()` is null while the proxy is being created, the service is not on the bus or
 * its properties are not loaded. `onChange` runs after the proxy is created, when the service
 * appears or vanishes and on every property change (gsd-color also changes `Temperature` often).
 * `destroy()` cancels the creation and disconnects the proxy.
 */
export class NightLightWatch {
  private proxy: Gio.DBusProxy | null = null;
  private readonly cancellable = new Gio.Cancellable();
  private readonly signals = new SignalConnections();

  constructor(private readonly onChange: () => void) {
    Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, COLOR_BUS_NAME, COLOR_PATH,
      COLOR_BUS_NAME, this.cancellable, (_source, result) => {
        if (this.cancellable.is_cancelled()) return;
        try {
          const proxy = Gio.DBusProxy.new_for_bus_finish(result);
          this.proxy = proxy;
          this.signals.add(proxy, proxy.connect('g-properties-changed', () => this.onChange()));
          this.signals.add(proxy, proxy.connect('notify::g-name-owner', () => this.onChange()));
        } catch (e) {
          console.warn(`[user-theme-sync] cannot create the Night Light proxy: ${e}`);
          return;
        }
        this.onChange();
      });
  }

  active(): boolean | null {
    const proxy = this.proxy;
    if (!proxy || proxy.get_name_owner() === null) return null;
    return proxy.get_cached_property(ACTIVE_PROPERTY)?.get_boolean() ?? null;
  }

  destroy(): void {
    this.cancellable.cancel();
    this.signals.disconnectAll();
    this.proxy = null;
  }
}

/** gsd-color's settings, or null when its schema is not installed. */
export function nightLightSettings(): Gio.Settings | null {
  const schema = lookupSchema(NIGHT_LIGHT_SCHEMA);
  return schema ? new Gio.Settings({ settings_schema: schema }) : null;
}

export function readNightLightKeys(settings: Gio.Settings): NightLightKeys {
  return {
    enabled: settings.get_boolean(NIGHT_LIGHT_ENABLED_KEY),
    automatic: settings.get_boolean(SCHEDULE_AUTOMATIC_KEY),
    from: settings.get_double(SCHEDULE_FROM_KEY),
    to: settings.get_double(SCHEDULE_TO_KEY),
  };
}
