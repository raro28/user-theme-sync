import { joinPath } from './paths.js';

/**
 * Entries of a theme's gtk-4.0/ dir that are never linked: GTK4 does not load a user
 * gtk-dark.css; settings.ini, bookmarks, servers are user GTK config files, not theme files.
 */
export const UNLINKED_ENTRIES: readonly string[] = ['bookmarks', 'gtk-dark.css', 'servers', 'settings.ini'];

/**
 * Entry name in $XDG_CONFIG_HOME/gtk-4.0 -> absolute targets this extension may have left there:
 * one after a sync completes; the old and the new target while a replace is in flight.
 */
export type LinkRecord = Readonly<Record<string, readonly string[]>>;

export type ExistingEntry =
  | { kind: 'absent' }
  | { kind: 'symlink'; target: string }
  /** Regular file, directory, or anything else that is not a symlink. */
  | { kind: 'other' };

export interface LinkSource {
  /** `<theme root>/<theme>/gtk-4.0`. */
  dir: string;
  /** Names of the top-level entries in `dir`. */
  entries: readonly string[];
}

export interface LinkPlanInput {
  /** `libadwaita-enabled`. */
  enabled: boolean;
  /** $XDG_CONFIG_HOME/gtk-4.0. */
  configDir: string;
  /** gtk-4.0 dir of the active mode's GTK theme; null when the theme is empty or has no gtk-4.0/gtk.css. */
  source: LinkSource | null;
  /** Links this extension wrote, from the state file. */
  record: LinkRecord;
  /** What occupies `configDir/<name>` for each name of entriesToInspect(); a missing name counts as foreign. */
  existing: Readonly<Record<string, ExistingEntry>>;
}

/** `expect`: the target the entry must still hold right before it is removed or replaced. */
export type LinkOp =
  | { op: 'remove'; name: string; path: string; expect: string }
  | { op: 'link'; name: string; path: string; target: string }
  | { op: 'replace'; name: string; path: string; target: string; expect: string };

/**
 * disabled: libadwaita-enabled is false. unsupported: enabled, but the theme has no gtk-4.0/gtk.css.
 * linked: links match the theme. conflict: an entry the theme provides is occupied by something
 * not in the record; nothing new is linked and only recorded links are removed.
 * error: the state file or an op failed (`error` says why); ops are those planned.
 */
export type LinkStatus = 'disabled' | 'unsupported' | 'linked' | 'conflict' | 'error';

/** `record`: the state file after all ops succeed. `error`: set with status 'error'. */
export interface LinkPlan { status: LinkStatus; ops: LinkOp[]; conflicts: string[]; record: LinkRecord; error?: string }

function isEntryName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !name.includes('/') && !name.includes('\0');
}

/** Entries of a theme's gtk-4.0/ dir that get linked (all but UNLINKED_ENTRIES), sorted. */
export function linkableEntries(names: readonly string[]): string[] {
  return names.filter(n => isEntryName(n) && !UNLINKED_ENTRIES.includes(n)).sort();
}

/** Names planLinks needs in `existing`: the recorded ones, plus the theme's when enabled. */
export function entriesToInspect(enabled: boolean, source: LinkSource | null, record: LinkRecord): string[] {
  const names = new Set(Object.keys(record));
  if (enabled && source) for (const n of linkableEntries(source.entries)) names.add(n);
  return [...names].sort();
}

const isTarget = (t: unknown): t is string => typeof t === 'string' && t.startsWith('/');

/**
 * State file contents -> record. A value is a target or a non-empty array of targets.
 * Unparseable text, invalid names and values with a non-absolute target are dropped.
 */
export function parseLinkRecord(text: string | null): LinkRecord {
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
    const targets: unknown[] = Array.isArray(v) ? v : [v];
    if (isEntryName(n) && targets.length > 0 && targets.every(isTarget)) record[n] = targets as string[];
  }
  return record;
}

/** Keys sorted; an entry with one target is written as a string. */
export function serializeLinkRecord(record: LinkRecord): string {
  const out = Object.keys(record).sort().map(n => [n, record[n].length === 1 ? record[n][0] : record[n]]);
  return `${JSON.stringify(Object.fromEntries(out), null, 2)}\n`;
}

/**
 * How the state file holding `onDisk` (null: absent) must change to hold `record`: `text` null
 * removes it (empty record); null when it already holds exactly that. Unparseable or
 * non-canonical contents always differ, so a corrupt file is rewritten.
 */
export function stateFileChange(onDisk: string | null, record: LinkRecord): { text: string | null } | null {
  const text = Object.keys(record).length === 0 ? null : serializeLinkRecord(record);
  return text === onDisk ? null : { text };
}

/**
 * An entry is ours only if it is recorded and its symlink target is one of its recorded targets.
 * Recorded entries that no longer match are dropped from the record and left untouched.
 */
export function planLinks(input: LinkPlanInput): LinkPlan {
  const { record } = input;
  const path = (n: string) => joinPath(input.configDir, n);
  const at = (n: string): ExistingEntry => (Object.hasOwn(input.existing, n) ? input.existing[n] : { kind: 'other' });
  /** Current target of an owned entry. */
  const held: Record<string, string> = {};
  for (const n of Object.keys(record)) {
    const x = at(n);
    if (isEntryName(n) && x.kind === 'symlink' && record[n].includes(x.target)) held[n] = x.target;
  }
  const owned = Object.keys(held).sort();
  const remove = (n: string): LinkOp => ({ op: 'remove', name: n, path: path(n), expect: held[n] });

  const source = input.enabled ? input.source : null;
  if (source === null) return { status: input.enabled ? 'unsupported' : 'disabled', ops: owned.map(remove), conflicts: [], record: {} };

  const entries = linkableEntries(source.entries);
  const conflicts = entries.filter(n => at(n).kind !== 'absent' && !owned.includes(n));
  if (conflicts.length > 0) return { status: 'conflict', ops: owned.map(remove), conflicts, record: {} };

  const want: Record<string, string> = Object.fromEntries(entries.map(n => [n, joinPath(source.dir, n)]));
  const ops: LinkOp[] = owned.filter(n => !entries.includes(n)).map(remove);
  for (const n of entries) {
    if (!owned.includes(n)) ops.push({ op: 'link', name: n, path: path(n), target: want[n] });
    else if (held[n] !== want[n]) ops.push({ op: 'replace', name: n, path: path(n), target: want[n], expect: held[n] });
  }
  return { status: 'linked', ops, conflicts: [], record: Object.fromEntries(entries.map(n => [n, [want[n]]])) };
}

/** Re-check right before an op: a link needs the entry absent; remove/replace need it to still hold `expect`. */
export function opStillValid(op: LinkOp, now: ExistingEntry): boolean {
  if (op.op === 'link') return now.kind === 'absent';
  return now.kind === 'symlink' && now.target === op.expect;
}

/** done: ran. skipped: opStillValid was false. failed: threw. not-run: an earlier op threw. */
export type OpOutcome = 'done' | 'skipped' | 'failed' | 'not-run';

/**
 * Record after running `plan.ops` with `outcomes` (same order). Untouched entries of `plan.record`
 * are kept; an op's entry is recorded only where it still holds our target.
 */
export function settledRecord(plan: Pick<LinkPlan, 'ops' | 'record'>, outcomes: readonly OpOutcome[]): LinkRecord {
  const record: Record<string, readonly string[]> = { ...plan.record };
  plan.ops.forEach((op, i) => {
    const o = outcomes[i] ?? 'not-run';
    delete record[op.name];
    if (op.op === 'link') {
      if (o === 'done') record[op.name] = [op.target];
    } else if (o === 'done') {
      if (op.op === 'replace') record[op.name] = [op.target];
    } else if (o === 'failed' && op.op === 'replace') {
      // A failed rename leaves the old or the new target.
      record[op.name] = [op.expect, op.target];
    } else if (o === 'not-run' || o === 'failed') {
      record[op.name] = [op.expect];
    }
  });
  return record;
}

/** Record to write before any op runs: `before` plus every link/replace target, so a crash at any point leaves only recorded links. */
export function intentRecord(before: LinkRecord, ops: readonly LinkOp[]): LinkRecord {
  const record: Record<string, readonly string[]> = { ...before };
  for (const op of ops) {
    if (op.op === 'remove') continue;
    const have = Object.hasOwn(record, op.name) ? record[op.name] : [];
    if (!have.includes(op.target)) record[op.name] = [...have, op.target];
  }
  return record;
}
