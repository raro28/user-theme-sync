import GioUnix from 'gi://GioUnix';

const MURAL_DESKTOP_ID = 'dev.muy.Mural.desktop';

/** Mural's desktop entry; null when the app is not installed. */
export function muralApp(): GioUnix.DesktopAppInfo | null {
  return GioUnix.DesktopAppInfo.new(MURAL_DESKTOP_ID);
}

/** Launches Mural if it is installed. */
export function launchMural(): void {
  muralApp()?.launch([], null);
}
