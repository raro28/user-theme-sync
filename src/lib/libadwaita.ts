import { joinPath } from './paths.js';
import { MODES, type Mode } from './scheme.js';

/** The user stylesheet GTK4 loads from $XDG_CONFIG_HOME/gtk-4.0 at app start. */
export const GTK_CSS = 'gtk.css';

/**
 * What this extension left at an entry of $XDG_CONFIG_HOME/gtk-4.0: an absolute symlink target
 * (0.2.0 links, only removed now) or `sha256:<hex>` of a regular file's contents.
 */
export type Mark = string;

/** Entry name -> marks it may hold: one after a sync completes; the old and the new while a replace is in flight. */
export type OwnRecord = Readonly<Record<string, readonly Mark[]>>;

export type ExistingEntry =
  | { kind: 'absent' }
  | { kind: 'symlink'; target: string }
  /** Regular file; `sha256`: hex digest of its contents. */
  | { kind: 'file'; sha256: string }
  /** Directory, unreadable file, or anything else. */
  | { kind: 'other' };

export function fileMark(sha256: string): Mark {
  return `sha256:${sha256}`;
}

/** The mark an entry holds; null for absent, other, and a relative symlink (never ours). */
function markOf(entry: ExistingEntry): Mark | null {
  if (entry.kind === 'symlink') return entry.target.startsWith('/') ? entry.target : null;
  if (entry.kind === 'file') return fileMark(entry.sha256);
  return null;
}

/** `s` as a double-quoted CSS string. */
function cssString(s: string): string {
  return `"${s.replace(/[\\"]/g, c => `\\${c}`).replace(/\n/g, '\\a ')}"`;
}

/**
 * The gtk.css this extension writes: each mode's file imported under its prefers-color-scheme
 * media query. GTK reads gtk.css once at app start and re-reads the imported files on every
 * color-scheme change. `modeUris`: file URIs of the per-mode files.
 */
export function gtkCssText(modeUris: Readonly<Record<Mode, string>>): string {
  const blocks = MODES.map(m => `@media (prefers-color-scheme: ${m}) { @import url(${cssString(modeUris[m])}); }\n`);
  return `/* Written by the user-theme-sync GNOME Shell extension; removed when its libadwaita override is turned off. */\n${blocks.join('')}`;
}

/** A per-mode file: imports the theme's gtk-4.0/gtk.css (url()s in it resolve against its dir); empty for stock Adwaita. */
export function modeCssText(themeCssUri: string | null): string {
  return themeCssUri === null ? '' : `@import url(${cssString(themeCssUri)});\n`;
}

export interface ModeFileInput {
  /** $XDG_STATE_HOME/user-theme-sync/<mode>.css. */
  path: string;
  /** `gtk-theme-<mode>`. */
  theme: string;
  /** File URI of the theme's gtk-4.0/gtk.css; null when it has none. */
  themeCssUri: string | null;
  /** Current contents; null when absent. */
  onDisk: string | null;
}

export interface OverrideInput {
  /** `libadwaita-enabled`. */
  enabled: boolean;
  /** $XDG_CONFIG_HOME/gtk-4.0. */
  configDir: string;
  /** gtkCssText of the per-mode files and its fileMark. */
  gtkCss: { text: string; mark: Mark };
  /** From the state file. */
  record: OwnRecord;
  /** What occupies `configDir/<name>` for each name of entriesToInspect(); a missing name counts as foreign. */
  existing: Readonly<Record<string, ExistingEntry>>;
  modes: Readonly<Record<Mode, ModeFileInput>>;
}

/**
 * remove/write act on `configDir/<name>`; `expect`: the mark it must still hold right before
 * (null: it must be absent). write-mode/remove-mode act on a per-mode file in this extension's
 * state dir. `themed`: the mode's theme has gtk-4.0/gtk.css.
 */
export type EntryOp =
  | { op: 'remove'; name: string; path: string; expect: Mark }
  | { op: 'write'; name: string; path: string; text: string; mark: Mark; expect: Mark | null };
export type ModeOp =
  | { op: 'write-mode'; mode: Mode; path: string; text: string; theme: string; themed: boolean }
  | { op: 'remove-mode'; mode: Mode; path: string };
export type OverrideOp = EntryOp | ModeOp;

export const isEntryOp = (op: OverrideOp): op is EntryOp => op.op === 'remove' || op.op === 'write';

/**
 * disabled: libadwaita-enabled is false. active: gtk.css is (or is about to be) ours.
 * conflict: gtk.css is occupied by something not ours; it is left alone (it may import the
 * per-mode files, which stay maintained). error: the state file or an op failed (`error` says
 * why); ops are those planned.
 */
export type OverrideStatus = 'disabled' | 'active' | 'conflict' | 'error';

/**
 * `record`: the state file after all ops succeed. `themed`: per mode, its theme has
 * gtk-4.0/gtk.css (else that mode gets stock Adwaita). `error`: set with status 'error'.
 */
export interface OverridePlan {
  status: OverrideStatus;
  ops: OverrideOp[];
  conflicts: string[];
  record: OwnRecord;
  themed: Readonly<Record<Mode, boolean>>;
  error?: string;
}

function isEntryName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !name.includes('/') && !name.includes('\0');
}

/** Names planOverride needs in `existing`: the recorded ones, plus gtk.css when enabled. */
export function entriesToInspect(enabled: boolean, record: OwnRecord): string[] {
  const names = new Set(Object.keys(record));
  if (enabled) names.add(GTK_CSS);
  return [...names].sort();
}

const isMark = (m: unknown): m is Mark => typeof m === 'string' && (m.startsWith('/') || /^sha256:[0-9a-f]{64}$/.test(m));

/**
 * State file contents -> record. A value is a mark or a non-empty array of marks. Unparseable
 * text, invalid names and values with an invalid mark are dropped.
 */
export function parseRecord(text: string | null): OwnRecord {
  if (text === null) return {};
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  const record: Record<string, string[]> = {};
  for (const [n, v] of Object.entries(data)) {
    const marks: unknown[] = Array.isArray(v) ? v : [v];
    if (isEntryName(n) && marks.length > 0 && marks.every(isMark)) record[n] = marks as string[];
  }
  return record;
}

/** Keys sorted; an entry with one mark is written as a string. */
export function serializeRecord(record: OwnRecord): string {
  const out = Object.keys(record).sort().map(n => [n, record[n].length === 1 ? record[n][0] : record[n]]);
  return `${JSON.stringify(Object.fromEntries(out), null, 2)}\n`;
}

/**
 * How the state file holding `onDisk` (null: absent) must change to hold `record`: `text` null
 * removes it (empty record); null when it already holds exactly that. Unparseable or
 * non-canonical contents always differ, so a corrupt file is rewritten.
 */
export function stateFileChange(onDisk: string | null, record: OwnRecord): { text: string | null } | null {
  const text = Object.keys(record).length === 0 ? null : serializeRecord(record);
  return text === onDisk ? null : { text };
}

/**
 * An entry is ours only if it is recorded and holds one of its recorded marks, or, while enabled,
 * it is gtk.css as a regular file holding exactly `gtkCss.text` (adopted: a lost or cleared
 * record); anything else is never touched. Recorded entries that no longer match are dropped from
 * the record. Enabled: every owned entry but gtk.css is removed and each per-mode file is written
 * when its text differs; then, unless gtk.css is foreign (conflict), it is written unless it
 * already holds our mark. Disabled: owned entries and the per-mode files are removed.
 */
export function planOverride(input: OverrideInput): OverridePlan {
  const { record } = input;
  const path = (n: string) => joinPath(input.configDir, n);
  const at = (n: string): ExistingEntry => (Object.hasOwn(input.existing, n) ? input.existing[n] : { kind: 'other' });
  /** Current mark of an owned entry. */
  const held: Record<string, Mark> = {};
  for (const n of Object.keys(record)) {
    const m = markOf(at(n));
    if (isEntryName(n) && m !== null && record[n].includes(m)) held[n] = m;
  }
  const { text, mark } = input.gtkCss;
  const gtkCss = at(GTK_CSS);
  if (input.enabled && gtkCss.kind === 'file' && fileMark(gtkCss.sha256) === mark) held[GTK_CSS] = mark;
  const owned = Object.keys(held).sort();
  const remove = (n: string): OverrideOp => ({ op: 'remove', name: n, path: path(n), expect: held[n] });
  const themed = { light: input.modes.light.themeCssUri !== null, dark: input.modes.dark.themeCssUri !== null };

  if (!input.enabled) {
    const ops = [...owned.map(remove),
      ...MODES.filter(m => input.modes[m].onDisk !== null).map((m): OverrideOp => ({ op: 'remove-mode', mode: m, path: input.modes[m].path }))];
    return { status: 'disabled', ops, conflicts: [], record: {}, themed };
  }

  const ops = owned.filter(n => n !== GTK_CSS).map(remove);
  for (const m of MODES) {
    const f = input.modes[m];
    const modeText = modeCssText(f.themeCssUri);
    if (f.onDisk !== modeText) ops.push({ op: 'write-mode', mode: m, path: f.path, text: modeText, theme: f.theme, themed: themed[m] });
  }
  if (gtkCss.kind !== 'absent' && !owned.includes(GTK_CSS)) return { status: 'conflict', ops, conflicts: [GTK_CSS], record: {}, themed };
  const now = Object.hasOwn(held, GTK_CSS) ? held[GTK_CSS] : null;
  if (now !== mark) ops.push({ op: 'write', name: GTK_CSS, path: path(GTK_CSS), text, mark, expect: now });
  return { status: 'active', ops, conflicts: [], record: { [GTK_CSS]: [mark] }, themed };
}

/** Re-check right before an entry op: it must still hold `expect` (write with null `expect`: be absent). */
export function opStillValid(op: EntryOp, now: ExistingEntry): boolean {
  if (op.op === 'write' && op.expect === null) return now.kind === 'absent';
  return markOf(now) === op.expect;
}

/** done: ran. skipped: opStillValid was false. failed: threw. not-run: an earlier op threw. */
export type OpOutcome = 'done' | 'skipped' | 'failed' | 'not-run';

/**
 * Record after running `plan.ops` with `outcomes` (same order). Untouched entries of `plan.record`
 * are kept; an entry op's entry is recorded wherever it may still hold our mark.
 */
export function settledRecord(plan: Pick<OverridePlan, 'ops' | 'record'>, outcomes: readonly OpOutcome[]): OwnRecord {
  const record: Record<string, readonly Mark[]> = { ...plan.record };
  plan.ops.forEach((op, i) => {
    if (!isEntryOp(op)) return;
    const o = outcomes[i] ?? 'not-run';
    delete record[op.name];
    if (o === 'done' || o === 'skipped') {
      if (o === 'done' && op.op === 'write') record[op.name] = [op.mark];
    } else if (op.op === 'remove') {
      record[op.name] = [op.expect];
    } else if (o === 'failed') {
      // A failed write may have renamed its temp file over the entry or not.
      record[op.name] = op.expect === null ? [op.mark] : [op.expect, op.mark];
    } else if (op.expect !== null) {
      record[op.name] = [op.expect];
    }
  });
  return record;
}

/** Record to write before any op runs: `before` plus every write's mark, so a crash at any point leaves only recorded entries. */
export function intentRecord(before: OwnRecord, ops: readonly OverrideOp[]): OwnRecord {
  const record: Record<string, readonly Mark[]> = { ...before };
  for (const op of ops) {
    if (op.op !== 'write') continue;
    const have = Object.hasOwn(record, op.name) ? record[op.name] : [];
    if (!have.includes(op.mark)) record[op.name] = [...have, op.mark];
  }
  return record;
}
