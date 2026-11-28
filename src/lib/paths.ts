/** Inputs for the theme search paths; the adapter fills these from GLib. */
export interface DataDirs {
  home: string;
  /** $XDG_DATA_HOME (GLib.get_user_data_dir()). */
  userDataDir: string;
  /** $XDG_DATA_DIRS (GLib.get_system_data_dirs()). */
  systemDataDirs: readonly string[];
}

/** Collapses '//', '.', '..' and trailing '/' of an absolute or relative POSIX path. */
export function normalizePath(path: string): string {
  const absolute = path.startsWith('/');
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') out.pop();
      else if (!absolute) out.push('..');
      continue;
    }
    out.push(part);
  }
  const joined = out.join('/');
  return absolute ? `/${joined}` : joined || '.';
}

export function joinPath(...parts: string[]): string {
  return normalizePath(parts.join('/'));
}

/** Absolute target of a symlink at `linkPath` whose stored target is `target`. */
export function resolveLinkTarget(linkPath: string, target: string): string {
  if (target.startsWith('/')) return normalizePath(target);
  const dir = normalizePath(linkPath).replace(/\/[^/]*$/, '') || '/';
  return joinPath(dir, target);
}

function searchPath(d: DataDirs, dotName: string, dataName: string): string[] {
  const all = [joinPath(d.home, dotName), joinPath(d.userDataDir, dataName),
    ...d.systemDataDirs.map(s => joinPath(s, dataName))];
  return all.filter((p, i) => all.indexOf(p) === i);
}

/** GTK and shell theme roots, highest priority first: ~/.themes, $XDG_DATA_HOME/themes, $XDG_DATA_DIRS/themes. */
export function themeRoots(d: DataDirs): string[] {
  return searchPath(d, '.themes', 'themes');
}

/** Icon and cursor theme roots, highest priority first: ~/.icons, $XDG_DATA_HOME/icons, $XDG_DATA_DIRS/icons. */
export function iconRoots(d: DataDirs): string[] {
  return searchPath(d, '.icons', 'icons');
}
