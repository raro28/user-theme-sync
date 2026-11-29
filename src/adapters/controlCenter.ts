import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';

const CONTROL_CENTER_DESKTOP_ID = 'org.gnome.Settings.desktop';

/** GNOME Settings' desktop entry; null when it is not installed. */
export function controlCenterApp(): GioUnix.DesktopAppInfo | null {
  return GioUnix.DesktopAppInfo.new(CONTROL_CENTER_DESKTOP_ID);
}

/**
 * Opens GNOME Settings' Displays panel (`gnome-control-center display`), which holds Night Light, with
 * `context` (the caller's display). Throws when it is not installed or the launch fails.
 */
export function launchNightLightSettings(context: Gio.AppLaunchContext): void {
  if (!controlCenterApp()) throw new Error('GNOME Settings is not installed');
  Gio.AppInfo.create_from_commandline('gnome-control-center display', 'Settings', Gio.AppInfoCreateFlags.SUPPORTS_STARTUP_NOTIFICATION)
    .launch([], context);
}
