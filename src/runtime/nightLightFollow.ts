import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { hourNow, nightLightSettings, readScheduleKeys, SunWatch, watchResume } from '../adapters/nightLight.js';
import { currentMode } from '../adapters/settings.js';
import { SignalConnections } from '../adapters/signals.js';
import {
  FOLLOW_NIGHT_LIGHT_KEY, SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY, manualChange, nextBoundary, reconcile, resolveSchedule,
  scheduleMode, type Hold, type Schedule,
} from '../lib/nightLight.js';
import type { Mode } from '../lib/scheme.js';
import { COLOR_SCHEME_KEY, INTERFACE_SCHEMA } from '../lib/targets.js';

const TAG = '[user-theme-sync]';

/** Upper bound of the wait for the next edge: a re-evaluation also catches wall-clock jumps (DST, time zone, clock set). */
const MAX_WAIT_SECONDS = 900;

const SCHEME_FOR_MODE: Record<Mode, string> = { dark: 'prefer-dark', light: 'default' };

/**
 * While `follow-night-light-schedule` is on: sets color-scheme to prefer-dark inside Night Light's
 * schedule window and to default outside it, at start and at each window edge. The window is the
 * schedule, not Night Light's active state. A color-scheme value that differs from the scheduled
 * mode and was not written here is held until the next edge. Re-evaluates on changes of the
 * schedule keys, of gsd-color's Sunrise/Sunset, on resume from suspend and on the edge timer.
 * `stop()` disconnects every handler, the D-Bus proxy and the timer.
 */
export class NightLightFollow {
  private readonly iface = new Gio.Settings({ schema_id: INTERFACE_SCHEMA });
  private readonly always = new SignalConnections();
  private readonly engaged = new SignalConnections();
  private color: Gio.Settings | null = null;
  private sun: SunWatch | null = null;
  private unwatchResume: (() => void) | null = null;
  private hold: Hold | null = null;
  private timer = 0;
  private warned = false;

  constructor(private readonly settings: Gio.Settings) {}

  start(): void {
    this.always.add(this.settings, this.settings.connect(`changed::${FOLLOW_NIGHT_LIGHT_KEY}`, () => this.sync()));
    this.sync();
  }

  stop(): void {
    this.always.disconnectAll();
    this.disengage();
  }

  private sync(): void {
    const follow = this.settings.get_boolean(FOLLOW_NIGHT_LIGHT_KEY);
    if (follow && !this.color) this.engage();
    else if (!follow) this.disengage();
  }

  private engage(): void {
    this.color = nightLightSettings();
    if (!this.color) {
      console.warn(`${TAG} night light: schema org.gnome.settings-daemon.plugins.color not installed; not following`);
      return;
    }
    for (const key of [SCHEDULE_AUTOMATIC_KEY, SCHEDULE_FROM_KEY, SCHEDULE_TO_KEY]) {
      this.engaged.add(this.color, this.color.connect(`changed::${key}`, () => this.evaluate()));
    }
    this.engaged.add(this.iface, this.iface.connect(`changed::${COLOR_SCHEME_KEY}`, () => this.onSchemeChanged()));
    this.sun = new SunWatch(() => this.evaluate());
    try {
      this.unwatchResume = watchResume(Gio.bus_get_sync(Gio.BusType.SYSTEM, null), () => this.evaluate());
    } catch (e) {
      console.warn(`${TAG} night light: cannot watch suspend/resume: ${e}`);
    }
    console.log(`${TAG} night light: following the schedule`);
    this.evaluate();
  }

  private disengage(): void {
    const was = this.color !== null;
    this.engaged.disconnectAll();
    this.sun?.destroy();
    this.sun = null;
    this.unwatchResume?.();
    this.unwatchResume = null;
    this.removeTimer();
    this.color = null;
    this.hold = null;
    this.warned = false;
    if (was) console.log(`${TAG} night light: stopped following`);
  }

  private schedule(): Schedule | null {
    if (!this.color) return null;
    const schedule = resolveSchedule(readScheduleKeys(this.color), this.sun?.times() ?? null);
    if (schedule === null && !this.warned) {
      console.log(`${TAG} night light: automatic schedule, waiting for gsd-color's Sunrise/Sunset`);
      this.warned = true;
    } else if (schedule !== null) {
      this.warned = false;
    }
    return schedule;
  }

  /** Writes the scheduled mode unless a manual change is held, then waits for the next edge. */
  private evaluate(): void {
    this.removeTimer();
    const schedule = this.schedule();
    if (!schedule) return this.wait(null);
    const hour = hourNow();
    const result = reconcile(this.hold, scheduleMode(hour, schedule), currentMode(this.iface), Date.now());
    this.hold = result.hold;
    if (result.write) {
      console.log(`${TAG} night light: ${result.write === 'dark' ? 'inside' : 'outside'} the schedule, ${COLOR_SCHEME_KEY}=${SCHEME_FOR_MODE[result.write]}`);
      this.iface.set_string(COLOR_SCHEME_KEY, SCHEME_FOR_MODE[result.write]);
    }
    this.wait(nextBoundary(hour, schedule.from, schedule.to));
  }

  /** A color-scheme value other than the scheduled mode, not written here, is held to the next edge. */
  private onSchemeChanged(): void {
    const schedule = this.schedule();
    if (!schedule) return;
    const hour = hourNow();
    const before = this.hold;
    this.hold = manualChange(this.hold, scheduleMode(hour, schedule), currentMode(this.iface), Date.now(), nextBoundary(hour, schedule.from, schedule.to));
    if (this.hold && this.hold !== before) console.log(`${TAG} night light: manual ${COLOR_SCHEME_KEY} change held until the next schedule edge`);
  }

  private wait(boundaryHours: number | null): void {
    const seconds = boundaryHours === null ? MAX_WAIT_SECONDS : Math.min(MAX_WAIT_SECONDS, Math.max(1, Math.ceil(boundaryHours * 3600) + 1));
    this.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
      this.timer = 0;
      this.evaluate();
      return GLib.SOURCE_REMOVE;
    });
  }

  private removeTimer(): void {
    if (this.timer) GLib.source_remove(this.timer);
    this.timer = 0;
  }
}
