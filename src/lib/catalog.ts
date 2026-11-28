export type TargetId = 'gtk' | 'icons' | 'cursor' | 'shell';
export interface ThemeInfo { id: string; name: string; libadwaita?: boolean }
export interface Catalog { list(target: TargetId): ThemeInfo[] }

/** Paths, relative to a theme dir, whose existence the adapter reports in ThemeDirProbe.present. */
export const PROBE_PATHS = ['gtk-3.0/gtk.css', 'gtk-4.0/gtk.css', 'gnome-shell/gnome-shell.css', 'cursors', 'index.theme'] as const;
export type ProbePath = (typeof PROBE_PATHS)[number];

/** One directory under a theme root. */
export interface ThemeDirProbe {
  /** Directory name; the value written to the target key. */
  id: string;
  present: readonly ProbePath[];
  /** Contents of index.theme, or null when absent or unreadable. */
  indexTheme: string | null;
}

/** GTK themes compiled into GTK itself; listed even without a directory. */
export const BUILTIN_GTK_THEMES = ['Adwaita', 'HighContrast'] as const;

export const DEFAULT_SHELL_THEME: ThemeInfo = { id: '', name: 'Default' };

/** Qualifying icon dirs that are not listed: `hicolor` is the fallback theme every icon theme inherits. */
export const EXCLUDED_ICON_THEMES: readonly string[] = ['hicolor'];

/** Parses a freedesktop key file: group -> key -> value. Comments and blank lines are skipped. */
export function parseKeyFile(text: string): Map<string, Map<string, string>> {
  const groups = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const group = /^\[(.+)\]$/.exec(line);
    if (group) {
      current = groups.get(group[1]) ?? new Map();
      groups.set(group[1], current);
      continue;
    }
    const eq = line.indexOf('=');
    if (current && eq > 0) current.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return groups;
}

export interface IndexTheme {
  /** Unlocalized Name from [Icon Theme], else [Desktop Entry], else [X-GNOME-Metatheme]. */
  name?: string;
  /** [Icon Theme] Directories plus ScaledDirectories; empty for cursor-only and GTK themes. */
  directories: string[];
}

export function parseIndexTheme(text: string): IndexTheme {
  const kf = parseKeyFile(text);
  const icon = kf.get('Icon Theme');
  const name = [icon, kf.get('Desktop Entry'), kf.get('X-GNOME-Metatheme')]
    .map(g => g?.get('Name'))
    .find(n => n !== undefined && n !== '');
  const list = (k: string) => (icon?.get(k) ?? '').split(',').map(s => s.trim()).filter(s => s !== '');
  return { name, directories: [...list('Directories'), ...list('ScaledDirectories')] };
}

export interface ThemeDirClass {
  gtk: boolean;
  libadwaita: boolean;
  shell: boolean;
  icons: boolean;
  cursor: boolean;
}

/** Classifies a theme dir. gtk/libadwaita/shell apply to theme roots, icons/cursor to icon roots. */
export function classifyThemeDir(probe: ThemeDirProbe): ThemeDirClass {
  const has = (p: ProbePath) => probe.present.includes(p);
  const index = probe.indexTheme === null ? null : parseIndexTheme(probe.indexTheme);
  return {
    gtk: has('gtk-3.0/gtk.css'),
    libadwaita: has('gtk-4.0/gtk.css'),
    shell: has('gnome-shell/gnome-shell.css'),
    icons: has('index.theme') && index !== null && index.directories.length > 0,
    cursor: has('cursors'),
  };
}

function displayName(probe: ThemeDirProbe): string {
  return (probe.indexTheme === null ? undefined : parseIndexTheme(probe.indexTheme).name) ?? probe.id;
}

function byName(a: ThemeInfo, b: ThemeInfo): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * First qualifying dir per id across roots (roots in priority order, user dirs first), so a user
 * dir overrides a system dir of the same name.
 */
function collect(roots: readonly (readonly ThemeDirProbe[])[], want: (c: ThemeDirClass) => boolean): Map<string, ThemeDirProbe> {
  const out = new Map<string, ThemeDirProbe>();
  for (const root of roots) {
    for (const probe of root) {
      if (!out.has(probe.id) && want(classifyThemeDir(probe))) out.set(probe.id, probe);
    }
  }
  return out;
}

export interface CatalogInput {
  /** Probes per theme root, in themeRoots() order. */
  themes: readonly (readonly ThemeDirProbe[])[];
  /** Probes per icon root, in iconRoots() order. */
  icons: readonly (readonly ThemeDirProbe[])[];
}

export function buildCatalog(input: CatalogInput): Catalog {
  const libadwaitaIds = new Set(collect(input.themes, c => c.libadwaita).keys());

  const gtk = [...collect(input.themes, c => c.gtk).values()]
    .map(p => ({ id: p.id, name: displayName(p), libadwaita: libadwaitaIds.has(p.id) }));
  for (const id of BUILTIN_GTK_THEMES) {
    if (!gtk.some(t => t.id === id)) gtk.push({ id, name: id, libadwaita: libadwaitaIds.has(id) });
  }

  const lists: Record<TargetId, ThemeInfo[]> = {
    gtk: gtk.sort(byName),
    shell: [DEFAULT_SHELL_THEME,
      ...[...collect(input.themes, c => c.shell).values()].map(p => ({ id: p.id, name: displayName(p) })).sort(byName)],
    icons: [...collect(input.icons, c => c.icons).values()].filter(p => !EXCLUDED_ICON_THEMES.includes(p.id)).map(p => ({ id: p.id, name: displayName(p) })).sort(byName),
    cursor: [...collect(input.icons, c => c.cursor).values()].map(p => ({ id: p.id, name: displayName(p) })).sort(byName),
  };
  return { list: target => lists[target].map(t => ({ ...t })) };
}
