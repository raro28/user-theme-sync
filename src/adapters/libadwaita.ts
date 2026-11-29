import type Gio from 'gi://Gio';
import {
  entriesToInspect, fileMark, gtkCssText, intentRecord, isEntryOp, opStillValid, parseRecord, planOverride, settledRecord, stateFileChange,
  type ExistingEntry, type ModeFileInput, type OpOutcome, type OverridePlan, type OwnRecord,
} from '../lib/libadwaita.js';
import { joinPath } from '../lib/paths.js';
import type { Mode } from '../lib/scheme.js';
import { LIBADWAITA_ENABLED_KEY, settingsKey } from '../lib/targets.js';
import { currentThemeRoots, gtk4ConfigDir, libadwaitaModeCssPath, libadwaitaRecordPath } from './env.js';
import { exists, fileUri, inspectEntry, readText, removeIfExists, removePath, sha256Hex, unwritableReason, writeText } from './fs.js';

/** `<root>/<theme>/gtk-4.0/gtk.css` of the first theme root holding it; null for '' or none. */
export function themeGtk4Css(theme: string, roots: readonly string[] = currentThemeRoots()): string | null {
  if (theme === '' || theme === '.' || theme === '..' || theme.includes('/')) return null;
  for (const root of roots) {
    const css = joinPath(root, theme, 'gtk-4.0', 'gtk.css');
    if (exists(css)) return css;
  }
  return null;
}

/** `gtk-theme-<mode>` per mode. */
export type ModeThemes = Readonly<Record<Mode, string>>;

/** Inspects only the recorded entries, plus gtk.css when enabled, the per-mode files and both modes' themes. */
function plan(themes: ModeThemes, enabled: boolean, record: OwnRecord): OverridePlan {
  const configDir = gtk4ConfigDir();
  const modeFile = (m: Mode): ModeFileInput => {
    const path = libadwaitaModeCssPath(m);
    const css = themeGtk4Css(themes[m]);
    return { path, theme: themes[m], themeCssUri: css === null ? null : fileUri(css), onDisk: readText(path) };
  };
  const modes = { light: modeFile('light'), dark: modeFile('dark') };
  const text = gtkCssText({ light: fileUri(modes.light.path), dark: fileUri(modes.dark.path) });
  const existing: Record<string, ExistingEntry> = Object.fromEntries(
    entriesToInspect(enabled, record).map(n => [n, inspectEntry(joinPath(configDir, n))]));
  return planOverride({ enabled, configDir, gtkCss: { text, mark: fileMark(sha256Hex(text)) }, record, existing, modes });
}

/**
 * Plan for `themes` (side-effect free). Its status is what prefs shows: 'error' when the plan has
 * ops and the state dir cannot be written, since syncLibadwaita then does nothing.
 */
export function inspectLibadwaita(themes: ModeThemes, enabled: boolean): OverridePlan {
  const p = plan(themes, enabled, parseRecord(readText(libadwaitaRecordPath())));
  const why = p.ops.length > 0 ? unwritableReason(libadwaitaRecordPath()) : null;
  return why === null ? p : { ...p, status: 'error', error: `cannot write the record: ${why}` };
}

/** `outcomes`: one per op, same order. */
export interface OverrideSyncResult extends OverridePlan { outcomes: OpOutcome[] }

/** Writes or removes the state file so it holds `record`; returns its new contents (null: no file). */
function saveRecord(path: string, onDisk: string | null, record: OwnRecord): string | null {
  const change = stateFileChange(onDisk, record);
  if (change === null) return onDisk;
  if (change.text === null) removeIfExists(path);
  else writeText(path, change.text);
  return change.text;
}

/**
 * Plans and executes. Before any op, the state file is written with intentRecord (the previous
 * record plus every mark about to be written); if that fails, nothing is done and the status is
 * 'error'. Each entry op re-checks its entry right before acting (opStillValid); files are written
 * atomically (temp file + rename, which replaces a symlink itself). Afterwards the state file is
 * rewritten to settledRecord (what was actually done), also when an op throws, and also when it
 * was unparseable; an op or state-file failure gives status 'error'.
 */
export function syncLibadwaita(themes: ModeThemes, enabled: boolean): OverrideSyncResult {
  const path = libadwaitaRecordPath();
  let onDisk = readText(path);
  const before = parseRecord(onDisk);
  const p = plan(themes, enabled, before);
  const outcomes: OpOutcome[] = p.ops.map(() => 'not-run');
  if (p.ops.length > 0) {
    try {
      onDisk = saveRecord(path, onDisk, intentRecord(before, p.ops));
    } catch (e) {
      return { ...p, status: 'error', error: `cannot write the record, nothing changed: ${e}`, outcomes };
    }
  }
  let error: string | undefined;
  try {
    p.ops.forEach((op, i) => {
      outcomes[i] = 'failed';
      if (isEntryOp(op) && !opStillValid(op, inspectEntry(op.path))) outcomes[i] = 'skipped';
      else {
        if (op.op === 'write' || op.op === 'write-mode') writeText(op.path, op.text);
        else if (op.op === 'remove') removePath(op.path);
        else removeIfExists(op.path);
        outcomes[i] = 'done';
      }
    });
  } catch (e) {
    error = `${e}`;
  }
  try {
    saveRecord(path, onDisk, settledRecord(p, outcomes));
  } catch (e) {
    error ??= `cannot write the record: ${e}`;
  }
  return error === undefined ? { ...p, outcomes } : { ...p, status: 'error', error, outcomes };
}

/** `gtk-theme-light`, `gtk-theme-dark` in `settings`. */
export function modeThemes(settings: Gio.Settings): ModeThemes {
  return { light: settings.get_string(settingsKey('gtk', 'light')), dark: settings.get_string(settingsKey('gtk', 'dark')) };
}

/** inspectLibadwaita for `settings`' Legacy apps themes and `libadwaita-enabled`. */
export function libadwaitaStatus(settings: Gio.Settings): OverridePlan {
  return inspectLibadwaita(modeThemes(settings), settings.get_boolean(LIBADWAITA_ENABLED_KEY));
}
