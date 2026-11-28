import type Gio from 'gi://Gio';
import {
  entriesToInspect, intentRecord, opStillValid, parseLinkRecord, planLinks, serializeLinkRecord, settledRecord,
  type ExistingEntry, type LinkPlan, type LinkRecord, type LinkSource, type OpOutcome,
} from '../lib/libadwaita.js';
import { joinPath } from '../lib/paths.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import { currentThemeRoots, gtk4ConfigDir, libadwaitaStatePath } from './env.js';
import {
  exists, inspectEntry, listNames, makeDirs, makeSymlink, readText, removeIfExists, removePath,
  replaceSymlink, unwritableReason, writeText,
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

/** Inspects only the recorded entries, plus the theme's when enabled. */
function plan(theme: string, enabled: boolean, record: LinkRecord): LinkPlan {
  const configDir = gtk4ConfigDir();
  const source = enabled ? resolveLibadwaitaSource(theme) : null;
  const existing: Record<string, ExistingEntry> = Object.fromEntries(
    entriesToInspect(enabled, source, record).map(n => [n, inspectEntry(joinPath(configDir, n))]));
  return planLinks({ enabled, configDir, source, record, existing });
}

/**
 * Plan for linking `theme` (side-effect free). Its status is what prefs shows: 'error' when the
 * plan has ops and the state file cannot be written, since syncLibadwaita then does nothing.
 */
export function inspectLibadwaita(theme: string, enabled: boolean): LinkPlan {
  const p = plan(theme, enabled, parseLinkRecord(readText(libadwaitaStatePath())));
  const why = p.ops.length > 0 ? unwritableReason(libadwaitaStatePath()) : null;
  return why === null ? p : { ...p, status: 'error', error: `cannot write the link record: ${why}` };
}

/** `outcomes`: one per op, same order. */
export interface LinkSyncResult extends LinkPlan { outcomes: OpOutcome[] }

/** Writes or removes the state file so it holds `record`; returns its new contents (null: no file). */
function saveRecord(path: string, onDisk: string | null, record: LinkRecord): string | null {
  const text = Object.keys(record).length === 0 ? null : serializeLinkRecord(record);
  if (text === onDisk) return onDisk;
  if (text === null) removeIfExists(path);
  else writeText(path, text);
  return text;
}

/**
 * Plans and executes. Before any op, the state file is written with intentRecord (the previous
 * record plus every target about to be linked); if that fails, nothing is done and the status is
 * 'error'. Each op re-checks its entry right before acting (opStillValid). Afterwards the state
 * file is rewritten to settledRecord (what was actually done), also when an op throws; an op or
 * state-file failure gives status 'error'.
 */
export function syncLibadwaita(theme: string, enabled: boolean): LinkSyncResult {
  const path = libadwaitaStatePath();
  const before = parseLinkRecord(readText(path));
  let onDisk = Object.keys(before).length === 0 ? null : serializeLinkRecord(before);
  const p = plan(theme, enabled, before);
  const outcomes: OpOutcome[] = p.ops.map(() => 'not-run');
  if (p.ops.length > 0) {
    try {
      onDisk = saveRecord(path, onDisk, intentRecord(before, p.ops));
    } catch (e) {
      return { ...p, status: 'error', error: `cannot write the link record, nothing changed: ${e}`, outcomes };
    }
  }
  let error: string | undefined;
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
  } catch (e) {
    error = `${e}`;
  }
  try {
    saveRecord(path, onDisk, settledRecord(p, outcomes));
  } catch (e) {
    error ??= `cannot write the link record: ${e}`;
  }
  return error === undefined ? { ...p, outcomes } : { ...p, status: 'error', error, outcomes };
}

/** inspectLibadwaita for the active mode's `gtk-theme-<mode>` and `libadwaita-enabled` in `settings`. */
export function libadwaitaStatus(settings: Gio.Settings): LinkPlan {
  return inspectLibadwaita(settings.get_string(settingsKey('gtk', currentMode())), settings.get_boolean(LIBADWAITA_ENABLED_KEY));
}
