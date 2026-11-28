import type Gio from 'gi://Gio';
import { LINK_ENTRIES, planLinks, type ExistingEntry, type LinkEntry, type LinkPlan, type LinkSource } from '../lib/libadwaita.js';
import { joinPath } from '../lib/paths.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import { currentThemeRoots, gtk4ConfigDir } from './env.js';
import { exists, inspectEntry, makeDirs, makeSymlink, removePath } from './fs.js';
import { currentMode } from './settings.js';

/** gtk-4.0 dir of the first theme root holding `<theme>/gtk-4.0/gtk.css`; null for '' or none. */
export function resolveLibadwaitaSource(theme: string, roots: readonly string[] = currentThemeRoots()): LinkSource | null {
  if (theme === '' || theme === '.' || theme === '..' || theme.includes('/')) return null;
  for (const root of roots) {
    const dir = joinPath(root, theme, 'gtk-4.0');
    if (exists(joinPath(dir, 'gtk.css'))) return { dir, entries: LINK_ENTRIES.filter(e => exists(joinPath(dir, e))) };
  }
  return null;
}

/** Plan for linking `theme` (side-effect free). Its status is what prefs shows. */
export function inspectLibadwaita(theme: string, enabled: boolean): LinkPlan {
  const roots = currentThemeRoots();
  const configDir = gtk4ConfigDir();
  const existing = Object.fromEntries(LINK_ENTRIES.map(e => [e, inspectEntry(joinPath(configDir, e))])) as Record<LinkEntry, ExistingEntry>;
  return planLinks({ enabled, configDir, themeRoots: roots, source: resolveLibadwaitaSource(theme, roots), existing });
}

/** Plans and executes. Throws on the first failing filesystem op. */
export function syncLibadwaita(theme: string, enabled: boolean): LinkPlan {
  const plan = inspectLibadwaita(theme, enabled);
  if (plan.ops.some(o => o.op === 'link')) makeDirs(gtk4ConfigDir());
  for (const op of plan.ops) {
    if (op.op === 'remove') removePath(op.path);
    else makeSymlink(op.path, op.target);
  }
  return plan;
}

/** inspectLibadwaita for the active mode's `gtk-theme-<mode>` and `libadwaita-enabled` in `settings`. */
export function libadwaitaStatus(settings: Gio.Settings): LinkPlan {
  return inspectLibadwaita(settings.get_string(settingsKey('gtk', currentMode())), settings.get_boolean(LIBADWAITA_ENABLED_KEY));
}
