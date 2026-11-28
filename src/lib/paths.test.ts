import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iconRoots, joinPath, normalizePath, resolveLinkTarget, themeRoots } from './paths.js';

test('normalizePath collapses separators, dots, trailing slash', () => {
  assert.equal(normalizePath('/usr//share/./themes/'), '/usr/share/themes');
  assert.equal(normalizePath('/a/b/../c'), '/a/c');
  assert.equal(normalizePath('/../a'), '/a');
  assert.equal(normalizePath('a/../../b'), '../b');
  assert.equal(normalizePath('/'), '/');
});

test('joinPath', () => {
  assert.equal(joinPath('/home/u/', '.themes'), '/home/u/.themes');
});

test('resolveLinkTarget: absolute and relative', () => {
  assert.equal(resolveLinkTarget('/h/.config/gtk-4.0/gtk.css', '/h/.themes/T/gtk-4.0/gtk.css'), '/h/.themes/T/gtk-4.0/gtk.css');
  assert.equal(resolveLinkTarget('/h/.config/gtk-4.0/gtk.css', '../../.themes/T/gtk-4.0/gtk.css'), '/h/.themes/T/gtk-4.0/gtk.css');
});

const dirs = { home: '/h', userDataDir: '/h/.local/share', systemDataDirs: ['/usr/local/share/', '/usr/share', '/usr/share/'] };

test('themeRoots: ~/.themes, XDG_DATA_HOME, XDG_DATA_DIRS, deduped', () => {
  assert.deepEqual(themeRoots(dirs), ['/h/.themes', '/h/.local/share/themes', '/usr/local/share/themes', '/usr/share/themes']);
});

test('iconRoots: ~/.icons, XDG_DATA_HOME, XDG_DATA_DIRS', () => {
  assert.deepEqual(iconRoots(dirs), ['/h/.icons', '/h/.local/share/icons', '/usr/local/share/icons', '/usr/share/icons']);
});
