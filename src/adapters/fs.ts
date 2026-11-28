import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type { ExistingEntry } from '../lib/libadwaita.js';

const decoder = new TextDecoder();
/** access(2) mode bits. */
const W_OK = 2;
const X_OK = 1;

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

/** Names of all entries in `dir` (any type); [] when unreadable. */
export function listNames(dir: string): string[] {
  const names: string[] = [];
  try {
    const en = Gio.File.new_for_path(dir).enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    for (let info = en.next_file(null); info !== null; info = en.next_file(null)) names.push(info.get_name());
    en.close(null);
  } catch {
    // Missing or unreadable dir: no entries.
  }
  return names;
}

/**
 * Atomically points the symlink at `path` to `target`: a symlink made at a temp name in the
 * same dir is renamed over `path` (rename(2); an existing symlink is replaced, not followed).
 */
export function replaceSymlink(path: string, target: string): void {
  const dest = Gio.File.new_for_path(path);
  const tmp = Gio.File.new_for_path(`${GLib.path_get_dirname(path)}/.${GLib.path_get_basename(path)}.${GLib.uuid_string_random()}.tmp`);
  tmp.make_symbolic_link(target, null);
  try {
    tmp.move(dest, Gio.FileCopyFlags.OVERWRITE | Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, null, null);
  } catch (e) {
    tmp.delete(null);
    throw e;
  }
}

/** Writes `text` to `path` atomically (GLib temp file + rename), creating parent dirs. */
export function writeText(path: string, text: string): void {
  GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
  GLib.file_set_contents(path, new TextEncoder().encode(text));
}

/**
 * Why writeText(path) would fail, judged from the file system without writing (null: no reason
 * found): `path` is a directory, or the nearest existing ancestor of its dir is not a writable dir.
 */
export function unwritableReason(path: string): string | null {
  if (GLib.file_test(path, GLib.FileTest.IS_DIR)) return `${path} is a directory`;
  let dir = GLib.path_get_dirname(path);
  while (!GLib.file_test(dir, GLib.FileTest.EXISTS) && dir !== '/') dir = GLib.path_get_dirname(dir);
  if (!GLib.file_test(dir, GLib.FileTest.IS_DIR)) return `${dir} is not a directory`;
  if (GLib.access(dir, W_OK | X_OK) !== 0) return `${dir} is not writable`;
  return null;
}

/** Deletes `path`; no-op when absent. */
export function removeIfExists(path: string): void {
  try {
    Gio.File.new_for_path(path).delete(null);
  } catch (e) {
    if (!(e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))) throw e;
  }
}
