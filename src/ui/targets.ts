import type { TargetId } from '../lib/catalog.js';
import type { Mode } from '../lib/scheme.js';

export interface TargetMeta { id: TargetId; title: string; subtitle: string }

/** Row order and labels. */
export const TARGETS: TargetMeta[] = [
  { id: 'gtk', title: 'Legacy apps', subtitle: 'GTK3 and non-libadwaita apps' },
  { id: 'icons', title: 'Icons', subtitle: '' },
  { id: 'cursor', title: 'Cursor', subtitle: '' },
  { id: 'shell', title: 'Shell', subtitle: 'Loaded by the User Themes extension' },
];

export const MODES: Mode[] = ['light', 'dark'];

export const MODE_LABEL: Record<Mode, string> = { light: 'Light', dark: 'Dark' };
export const MODE_ICON: Record<Mode, string> = {
  light: 'weather-clear-symbolic',
  dark: 'weather-clear-night-symbolic',
};
