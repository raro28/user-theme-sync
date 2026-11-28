export type Mode = 'light' | 'dark';

/** Mode for an `org.gnome.desktop.interface color-scheme` value: 'prefer-dark' -> dark, else light. */
export function modeForScheme(scheme: string): Mode {
  return scheme === 'prefer-dark' ? 'dark' : 'light';
}
