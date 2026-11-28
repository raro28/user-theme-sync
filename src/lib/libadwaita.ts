import { joinPath, normalizePath, resolveLinkTarget } from './paths.js';

/** Entries of a theme's gtk-4.0/ dir that are linked into $XDG_CONFIG_HOME/gtk-4.0/. */
export const LINK_ENTRIES = ['gtk.css', 'gtk-dark.css', 'assets'] as const;
export type LinkEntry = (typeof LINK_ENTRIES)[number];

export type ExistingEntry =
  | { kind: 'absent' }
  | { kind: 'symlink'; target: string }
  /** Regular file, directory, or anything else that is not a symlink. */
  | { kind: 'other' };

export interface LinkSource {
  /** `<theme root>/<theme>/gtk-4.0`. */
  dir: string;
  /** Entries that exist in `dir`. */
  entries: readonly LinkEntry[];
}

export interface LinkPlanInput {
  /** `libadwaita-enabled`. */
  enabled: boolean;
  /** $XDG_CONFIG_HOME/gtk-4.0. */
  configDir: string;
  /** themeRoots(); a symlink is ours only if it points at `<root>/<theme>/gtk-4.0/<entry>`. */
  themeRoots: readonly string[];
  /** gtk-4.0 dir of the active mode's GTK theme; null when the theme is empty or has no gtk-4.0/gtk.css. */
  source: LinkSource | null;
  existing: Readonly<Record<LinkEntry, ExistingEntry>>;
}

export type LinkOp = { op: 'remove'; path: string } | { op: 'link'; path: string; target: string };

/**
 * disabled: libadwaita-enabled is false. unsupported: enabled, but the theme has no gtk-4.0/gtk.css.
 * linked: links match the theme. conflict: a regular file or foreign symlink occupies an entry the
 * theme provides; nothing is linked and only our own links are removed.
 */
export type LinkStatus = 'disabled' | 'unsupported' | 'linked' | 'conflict';

export interface LinkPlan { status: LinkStatus; ops: LinkOp[]; conflicts: LinkEntry[] }

/** True when the symlink at `linkPath` (stored target `target`) points at `<root>/<theme>/gtk-4.0/<entry>`. */
export function isManagedLink(linkPath: string, target: string, entry: LinkEntry, themeRoots: readonly string[]): boolean {
  const resolved = resolveLinkTarget(linkPath, target);
  return themeRoots.some(root => {
    const prefix = `${normalizePath(root)}/`;
    if (!resolved.startsWith(prefix)) return false;
    const parts = resolved.slice(prefix.length).split('/');
    return parts.length === 3 && parts[1] === 'gtk-4.0' && parts[2] === entry;
  });
}

export function planLinks(input: LinkPlanInput): LinkPlan {
  const source = input.enabled ? input.source : null;
  const status: LinkStatus = !input.enabled ? 'disabled' : source === null ? 'unsupported' : 'linked';
  const path = (e: LinkEntry) => joinPath(input.configDir, e);
  const desired = (e: LinkEntry) => (source?.entries.includes(e) ? joinPath(source.dir, e) : null);
  const managed = (e: LinkEntry) => {
    const x = input.existing[e];
    return x.kind === 'symlink' && isManagedLink(path(e), x.target, e, input.themeRoots);
  };

  const conflicts = LINK_ENTRIES.filter(e => desired(e) !== null && input.existing[e].kind !== 'absent' && !managed(e));
  if (conflicts.length > 0) {
    return { status: 'conflict', conflicts, ops: LINK_ENTRIES.filter(managed).map(e => ({ op: 'remove', path: path(e) })) };
  }

  const ops: LinkOp[] = [];
  for (const e of LINK_ENTRIES) {
    const want = desired(e);
    const x = input.existing[e];
    if (managed(e)) {
      if (x.kind === 'symlink' && want !== null && resolveLinkTarget(path(e), x.target) === want) continue;
      ops.push({ op: 'remove', path: path(e) });
    }
    if (want !== null) ops.push({ op: 'link', path: path(e), target: want });
  }
  return { status, ops, conflicts: [] };
}
