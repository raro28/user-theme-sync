import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {
  NIGHT_LIGHT_SCHEMA, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY, type ScheduleKeys, type SunTimes,
} from '../lib/nightLight.js';
import { lookupSchema } from './settings.js';
import { SignalConnections } from './signals.js';

const COLOR_BUS_NAME = 'org.gnome.SettingsDaemon.Color';
const COLOR_PATH = '/org/gnome/SettingsDaemon/Color';

const LOGIN_PATH = '/org/freedesktop/login1';
const LOGIN_MANAGER_IFACE = 'org.freedesktop.login1.Manager';

/** gsd-color's settings, or null when its schema is not installed. */
export function nightLightSettings(): Gio.Settings | null {
  const schema = lookupSchema(NIGHT_LIGHT_SCHEMA);
  return schema ? new Gio.Settings({ settings_schema: schema }) : null;
}

export function readScheduleKeys(settings: Gio.Settings): ScheduleKeys {
  return {
    automatic: settings.get_boolean(SCHEDULE_AUTOMATIC_KEY),
    from: settings.get_double(SCHEDULE_FROM_KEY),
    to: settings.get_double(SCHEDULE_TO_KEY),
  };
}

/** Local wall-clock hour of the day (0 <= hour < 24), with minutes and seconds as the fraction. */
export function hourNow(): number {
  const now = GLib.DateTime.new_now_local();
  return now.get_hour() + now.get_minute() / 60 + now.get_seconds() / 3600;
}

/**
 * `Sunrise`/`Sunset` of gsd-color on the session bus, read from a proxy that never starts the
 * service. `times()` is null while the proxy is being created, the service is not on the bus or
 * its properties are not loaded; `onChange` runs when that or a value changes. `destroy()`
 * cancels the creation and disconnects the proxy.
 */
export class SunWatch {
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

  times(): SunTimes | null {
    const proxy = this.proxy;
    if (!proxy || proxy.get_name_owner() === null) return null;
    const sunrise = proxy.get_cached_property('Sunrise');
    const sunset = proxy.get_cached_property('Sunset');
    return sunrise && sunset ? { sunrise: sunrise.get_double(), sunset: sunset.get_double() } : null;
  }

  destroy(): void {
    this.cancellable.cancel();
    this.signals.disconnectAll();
    this.proxy = null;
  }
}

/**
 * Calls `onResume` after logind's PrepareForSleep(false) on `bus` (the system bus): GLib timeouts
 * run on the monotonic clock, which does not advance while suspended. Returns the unsubscribe function.
 */
export function watchResume(bus: Gio.DBusConnection, onResume: () => void): () => void {
  const id = bus.signal_subscribe(null, LOGIN_MANAGER_IFACE, 'PrepareForSleep', LOGIN_PATH, null, Gio.DBusSignalFlags.NONE,
    (_bus, _sender, _path, _iface, _signal, params) => {
      const [sleeping] = params.deepUnpack() as [boolean];
      if (!sleeping) onResume();
    });
  return () => bus.signal_unsubscribe(id);
}
