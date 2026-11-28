import { joinPath } from './paths.js';

/**
 * Entries of a theme's gtk-4.0/ dir that are never linked: GTK4 does not load a user
 * gtk-dark.css; settings.ini, bookmarks, servers are user GTK config files, not theme files.
 */
export const UNLINKED_ENTRIES: readonly string[] = ['bookmarks', 'gtk-dark.css', 'servers', 'settings.ini'];

/** Entry name in $XDG_CONFIG_HOME/gtk-4.0 -> absolute target this extension wrote there. */
export type LinkRecord = Readonly<Record<string, string>>;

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
 */
export type LinkStatus = 'disabled' | 'unsupported' | 'linked' | 'conflict';

/** `record`: the state file after all ops succeed. */
export interface LinkPlan { status: LinkStatus; ops: LinkOp[]; conflicts: string[]; record: LinkRecord }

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

/** State file contents -> record. Unparseable text, invalid names and non-absolute targets are dropped. */
export function parseLinkRecord(text: string | null): LinkRecord {
  if (text === null) return {};
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  return Object.fromEntries(Object.entries(data)
    .filter((e): e is [string, string] => isEntryName(e[0]) && typeof e[1] === 'string' && e[1].startsWith('/')));
}

export function serializeLinkRecord(record: LinkRecord): string {
  return `${JSON.stringify(Object.fromEntries(Object.keys(record).sort().map(n => [n, record[n]])), null, 2)}\n`;
}

/**
 * An entry is ours only if it is recorded and its symlink target still equals the recorded
 * target. Recorded entries that no longer match are dropped from the record and left untouched.
 */
export function planLinks(input: LinkPlanInput): LinkPlan {
  const { record } = input;
  const path = (n: string) => joinPath(input.configDir, n);
  const at = (n: string): ExistingEntry => (Object.hasOwn(input.existing, n) ? input.existing[n] : { kind: 'other' });
  const owned = Object.keys(record).filter(n => {
    const x = at(n);
    return isEntryName(n) && x.kind === 'symlink' && x.target === record[n];
  }).sort();
  const remove = (n: string): LinkOp => ({ op: 'remove', name: n, path: path(n), expect: record[n] });

  const source = input.enabled ? input.source : null;
  if (source === null) return { status: input.enabled ? 'unsupported' : 'disabled', ops: owned.map(remove), conflicts: [], record: {} };

  const entries = linkableEntries(source.entries);
  const conflicts = entries.filter(n => at(n).kind !== 'absent' && !owned.includes(n));
  if (conflicts.length > 0) return { status: 'conflict', ops: owned.map(remove), conflicts, record: {} };

  const want: Record<string, string> = Object.fromEntries(entries.map(n => [n, joinPath(source.dir, n)]));
  const ops: LinkOp[] = owned.filter(n => !entries.includes(n)).map(remove);
  for (const n of entries) {
    if (!owned.includes(n)) ops.push({ op: 'link', name: n, path: path(n), target: want[n] });
    else if (record[n] !== want[n]) ops.push({ op: 'replace', name: n, path: path(n), target: want[n], expect: record[n] });
  }
  return { status: 'linked', ops, conflicts: [], record: want };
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
  const record: Record<string, string> = { ...plan.record };
  plan.ops.forEach((op, i) => {
    const o = outcomes[i] ?? 'not-run';
    delete record[op.name];
    if (o === 'done' && op.op !== 'remove') record[op.name] = op.target;
    else if ((o === 'failed' || o === 'not-run') && op.op !== 'link') record[op.name] = op.expect;
  });
  return record;
}
