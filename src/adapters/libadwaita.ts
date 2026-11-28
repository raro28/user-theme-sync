import type Gio from 'gi://Gio';
import {
  entriesToInspect, opStillValid, parseLinkRecord, planLinks, serializeLinkRecord, settledRecord,
  type ExistingEntry, type LinkPlan, type LinkRecord, type LinkSource, type OpOutcome,
} from '../lib/libadwaita.js';
import { joinPath } from '../lib/paths.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import { currentThemeRoots, gtk4ConfigDir, libadwaitaStatePath } from './env.js';
import {
  exists, inspectEntry, listNames, makeDirs, makeSymlink, readText, removeIfExists, removePath,
  replaceSymlink, writeText,
} from './fs.js';
import { currentMode } from './settings.js';

/** gtk-4.0 dir of the first theme root holding `<theme>/gtk-4.0/gtk.css`; null for '' or none. */
export function resolveLibadwaitaSource(theme: string, roots: readonly string[] = currentThemeRoots()): LinkSource | null {
  if (theme === '' || theme === '.' || theme === '..' || theme.includes('/')) return null;
  for (const root of roots) {
    const dir = joinPath(root, theme, 'gtk-4.0');
    if (exists(joinPath(dir, 'gtk.css'))) return { dir, entries: listNames(dir) };
  }
  return null;
}

function readRecord(): LinkRecord {
  return parseLinkRecord(readText(libadwaitaStatePath()));
}

/** Inspects only the recorded entries, plus the theme's when enabled. */
function plan(theme: string, enabled: boolean, record: LinkRecord): LinkPlan {
  const configDir = gtk4ConfigDir();
  const source = enabled ? resolveLibadwaitaSource(theme) : null;
  const existing: Record<string, ExistingEntry> = Object.fromEntries(
    entriesToInspect(enabled, source, record).map(n => [n, inspectEntry(joinPath(configDir, n))]));
  return planLinks({ enabled, configDir, source, record, existing });
}

/** Plan for linking `theme` (side-effect free). Its status is what prefs shows. */
export function inspectLibadwaita(theme: string, enabled: boolean): LinkPlan {
  return plan(theme, enabled, readRecord());
}

/** `outcomes`: one per op, same order. */
export interface LinkSyncResult extends LinkPlan { outcomes: OpOutcome[] }

/**
 * Plans and executes. Each op re-checks its entry right before acting (opStillValid). The state
 * file is rewritten (only when changed) to what was actually done, also when an op throws; the
 * first failing op's error is rethrown.
 */
export function syncLibadwaita(theme: string, enabled: boolean): LinkSyncResult {
  const before = readRecord();
  const p = plan(theme, enabled, before);
  const outcomes: OpOutcome[] = p.ops.map(() => 'not-run');
  try {
    if (p.ops.some(o => o.op === 'link')) makeDirs(gtk4ConfigDir());
    p.ops.forEach((op, i) => {
      outcomes[i] = 'failed';
      if (!opStillValid(op, inspectEntry(op.path))) outcomes[i] = 'skipped';
      else {
        if (op.op === 'link') makeSymlink(op.path, op.target);
        else if (op.op === 'remove') removePath(op.path);
        else replaceSymlink(op.path, op.target);
        outcomes[i] = 'done';
      }
    });
  } finally {
    const record = settledRecord(p, outcomes);
    const text = serializeLinkRecord(record);
    if (text !== serializeLinkRecord(before)) {
      if (Object.keys(record).length === 0) removeIfExists(libadwaitaStatePath());
      else writeText(libadwaitaStatePath(), text);
    }
  }
  return { ...p, outcomes };
}

/** inspectLibadwaita for the active mode's `gtk-theme-<mode>` and `libadwaita-enabled` in `settings`. */
export function libadwaitaStatus(settings: Gio.Settings): LinkPlan {
  return inspectLibadwaita(settings.get_string(settingsKey('gtk', currentMode())), settings.get_boolean(LIBADWAITA_ENABLED_KEY));
}
