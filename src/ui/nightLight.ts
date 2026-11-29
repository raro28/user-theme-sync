import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import { readNightLightKeys } from '../adapters/nightLight.js';
import type { SignalConnections } from '../adapters/signals.js';
import { FOLLOW_NIGHT_LIGHT_KEY, nightLightSummary } from '../lib/nightLight.js';
import { bindBoolAction } from './bind.js';
import { launchOrToast } from './toast.js';
import type { PrefsStatus } from './types.js';

/**
 * The Dark Style Follows Night Light switch. Its subtitle summarizes Night Light's schedule from
 * gsd-color's keys (`nightLight`, null when their schema is not installed) and follows their
 * changes; a flat button opens GNOME Settings while it is installed.
 */
export function nightLightGroup(
  settings: Gio.Settings,
  nightLight: Gio.Settings | null,
  status: PrefsStatus,
  signals: SignalConnections,
): Adw.PreferencesGroup {
  const group = new Adw.PreferencesGroup({
    description: 'Turns on Night Light. Dark style while it is on, light while it is off. '
      + 'A style you pick by hand stays until Night Light next turns on or off.',
  });
  const row = new Adw.SwitchRow({ title: 'Dark Style Follows Night Light' });
  bindBoolAction(row, settings.create_action(FOLLOW_NIGHT_LIGHT_KEY), signals);
  row.add_suffix(settingsButton(status));
  if (nightLight) {
    const sync = () => {
      row.subtitle = nightLightSummary(readNightLightKeys(nightLight));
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

/** Opens GNOME Settings at Night Light; shown while GNOME Settings is installed. */
function settingsButton(status: PrefsStatus): Gtk.Button {
  const button = new Gtk.Button({
    icon_name: 'adw-external-link-symbolic',
    tooltip_text: 'Night Light Settings',
    valign: Gtk.Align.CENTER,
    css_classes: ['flat'],
  });
  button.connect('clicked', () => launchOrToast(button, 'GNOME Settings', () => status.openNightLightSettings(button.get_display().get_app_launch_context())));
  const sync = () => {
    button.visible = status.snapshot().controlCenterInstalled;
  };
  sync();
  status.subscribe(sync);
  return button;
}
