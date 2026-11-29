import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import { readScheduleKeys } from '../adapters/nightLight.js';
import type { SignalConnections } from '../adapters/signals.js';
import { FOLLOW_NIGHT_LIGHT_KEY, windowSubtitle } from '../lib/nightLight.js';
import { bindBoolAction } from './bind.js';

/**
 * The Follow Night Light Schedule switch; its subtitle shows the window from gsd-color's schedule
 * keys (`nightLight`, null when their schema is not installed) and follows their changes.
 */
export function nightLightGroup(settings: Gio.Settings, nightLight: Gio.Settings | null, signals: SignalConnections): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    description: 'Switches the system style to dark inside Night Light’s schedule and back to light outside it, '
      + 'whether or not the warm filter is on. A style you pick by hand stays until the schedule next changes it.',
  });
  const row = new Adw.SwitchRow({ title: 'Follow Night Light Schedule' });
  bindBoolAction(row, settings.create_action(FOLLOW_NIGHT_LIGHT_KEY), signals);
  if (nightLight) {
    const sync = () => {
      row.subtitle = windowSubtitle(readScheduleKeys(nightLight));
    };
    sync();
    signals.add(nightLight, nightLight.connect('changed', sync));
  } else {
    row.subtitle = 'Night Light settings are not installed';
    row.sensitive = false;
  }
  group.add(row);
  return group;
}
