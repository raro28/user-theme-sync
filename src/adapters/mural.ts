import type Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';

const MURAL_DESKTOP_ID = 'dev.muy.Mural.desktop';

/** Mural's desktop entry; null when the app is not installed. */
export function muralApp(): GioUnix.DesktopAppInfo | null {
  return GioUnix.DesktopAppInfo.new(MURAL_DESKTOP_ID);
}

/** Launches Mural with `context` (the caller's display). Throws when it is not installed or the launch fails. */
export function launchMural(context: Gio.AppLaunchContext): void {
  const app = muralApp();
  if (!app) throw new Error('Mural is not installed');
  app.launch([], context);
}
