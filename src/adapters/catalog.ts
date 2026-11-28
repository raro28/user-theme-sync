import { buildCatalog, PROBE_PATHS, type Catalog, type ThemeDirProbe } from '../lib/catalog.js';
import { joinPath } from '../lib/paths.js';
import { currentIconRoots, currentThemeRoots } from './env.js';
import { exists, listDirs, readText } from './fs.js';

function probeRoot(root: string): ThemeDirProbe[] {
  return listDirs(root).map(id => {
    const dir = joinPath(root, id);
    const present = PROBE_PATHS.filter(p => exists(joinPath(dir, p)));
    return { id, present, indexTheme: present.includes('index.theme') ? readText(joinPath(dir, 'index.theme')) : null };
  });
}

/** Scans the theme and icon search paths now. Synchronous; call again to rescan. */
export function loadCatalog(): Catalog {
  return buildCatalog({ themes: currentThemeRoots().map(probeRoot), icons: currentIconRoots().map(probeRoot) });
}
