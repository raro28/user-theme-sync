import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type { ExistingEntry } from '../lib/libadwaita.js';

const decoder = new TextDecoder();

/** True if `path` exists (following symlinks). */
export function exists(path: string): boolean {
  return GLib.file_test(path, GLib.FileTest.EXISTS);
}

/** Names of the directories (or symlinks to directories) in `dir`; [] when unreadable. */
export function listDirs(dir: string): string[] {
  const names: string[] = [];
  try {
    const en = Gio.File.new_for_path(dir).enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NONE, null);
    for (let info = en.next_file(null); info !== null; info = en.next_file(null)) {
      if (info.get_file_type() === Gio.FileType.DIRECTORY) names.push(info.get_name());
    }
    en.close(null);
  } catch {
    // Missing or unreadable root: no themes from it.
  }
  return names;
}

/** UTF-8 contents of `path`, or null. */
export function readText(path: string): string | null {
  try {
    const [ok, bytes] = GLib.file_get_contents(path);
    return ok ? decoder.decode(bytes) : null;
  } catch {
    return null;
  }
}

/** What occupies `path`, without following a symlink. */
export function inspectEntry(path: string): ExistingEntry {
  let info: Gio.FileInfo;
  try {
    info = Gio.File.new_for_path(path).query_info('standard::type,standard::symlink-target', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
  } catch (e) {
    if (e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) return { kind: 'absent' };
    throw e;
  }
  if (info.get_file_type() === Gio.FileType.SYMBOLIC_LINK) return { kind: 'symlink', target: info.get_symlink_target() ?? '' };
  return { kind: 'other' };
}

export function makeDirs(path: string): void {
  GLib.mkdir_with_parents(path, 0o755);
}

export function makeSymlink(path: string, target: string): void {
  Gio.File.new_for_path(path).make_symbolic_link(target, null);
}

/** Deletes `path` itself (a symlink is removed, not its target). */
export function removePath(path: string): void {
  Gio.File.new_for_path(path).delete(null);
}
