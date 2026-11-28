import type { Mode } from '../lib/scheme.js';
import type { TargetId } from './types.js';

export interface TargetMeta { id: TargetId; title: string; subtitle: string; keyPrefix: string }

/** Row order and labels. keyPrefix names the schema keys `<prefix>-enabled/-light/-dark`. */
export const TARGETS: TargetMeta[] = [
  { id: 'gtk', title: 'Legacy apps', subtitle: 'GTK3 and non-libadwaita apps', keyPrefix: 'gtk-theme' },
  { id: 'icons', title: 'Icons', subtitle: '', keyPrefix: 'icon-theme' },
  { id: 'cursor', title: 'Cursor', subtitle: '', keyPrefix: 'cursor-theme' },
  { id: 'shell', title: 'Shell', subtitle: 'Loaded by the User Themes extension', keyPrefix: 'shell-theme' },
];

export const MODES: Mode[] = ['light', 'dark'];

export const MODE_LABEL: Record<Mode, string> = { light: 'Light', dark: 'Dark' };
export const MODE_ICON: Record<Mode, string> = {
  light: 'weather-clear-symbolic',
  dark: 'weather-clear-night-symbolic',
};

export function enabledKey(t: TargetMeta): string {
  return `${t.keyPrefix}-enabled`;
}

export function modeKey(t: TargetMeta, mode: Mode): string {
  return `${t.keyPrefix}-${mode}`;
}

export function targetMeta(id: TargetId): TargetMeta {
  return TARGETS.find((t) => t.id === id)!;
}
