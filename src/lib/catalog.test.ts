import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, classifyThemeDir, parseIndexTheme, type ThemeDirProbe } from './catalog.js';

const metatheme = (name: string) => `[Desktop Entry]\nType=X-GNOME-Metatheme\nName=${name}\n\n[X-GNOME-Metatheme]\nGtkTheme=${name}\n`;
const iconIndex = (name: string, dirs: string) => `# c\n[Icon Theme]\nName=${name}\nName[de]=X\nInherits=hicolor\n${dirs}\n\n[16x16/apps]\nSize=16\n`;

test('parseIndexTheme: icon theme name and directories', () => {
  assert.deepEqual(parseIndexTheme(iconIndex('Papirus', 'Directories=16x16/apps, 22x22/apps\nScaledDirectories=16x16@2/apps')),
    { name: 'Papirus', directories: ['16x16/apps', '22x22/apps', '16x16@2/apps'] });
});
test('parseIndexTheme: metatheme name, no directories', () => {
  assert.deepEqual(parseIndexTheme(metatheme('Colloid Dark')), { name: 'Colloid Dark', directories: [] });
});
test('parseIndexTheme: cursor-only and empty Name', () => {
  assert.deepEqual(parseIndexTheme('[Icon Theme]\nName=\nInherits=Adwaita\n'), { name: undefined, directories: [] });
});

test('classifyThemeDir', () => {
  const c = classifyThemeDir({ id: 'T', present: ['gtk-3.0/gtk.css', 'gtk-4.0/gtk.css', 'gnome-shell/gnome-shell.css', 'index.theme'], indexTheme: metatheme('T') });
  assert.deepEqual(c, { gtk: true, libadwaita: true, shell: true, icons: false, cursor: false });
  const cur = classifyThemeDir({ id: 'C', present: ['cursors', 'index.theme'], indexTheme: '[Icon Theme]\nName=C\n' });
  assert.deepEqual(cur, { gtk: false, libadwaita: false, shell: false, icons: false, cursor: true });
  const both = classifyThemeDir({ id: 'Q', present: ['cursors', 'index.theme'], indexTheme: iconIndex('Q', 'Directories=16/apps') });
  assert.equal(both.icons, true);
  assert.equal(both.cursor, true);
  assert.equal(classifyThemeDir({ id: 'B', present: [], indexTheme: null }).icons, false);
});

const p = (id: string, present: ThemeDirProbe['present'], indexTheme: string | null = null): ThemeDirProbe => ({ id, present, indexTheme });

test('buildCatalog: gtk lists gtk-3.0/gtk.css dirs plus built-ins; key-binding-only dirs excluded, sorted by name, libadwaita flag', () => {
  const cat = buildCatalog({
    themes: [
      [p('Zed', ['gtk-3.0/gtk.css', 'gtk-4.0/gtk.css', 'index.theme'], metatheme('alpha zed')), p('OnlyShell', ['gnome-shell/gnome-shell.css']), p('Emacs', [])],
      [p('Colloid', ['gtk-3.0/gtk.css']), p('Adwaita', ['gtk-3.0/gtk.css'])],
    ],
    icons: [],
  });
  assert.deepEqual(cat.list('gtk'), [
    { id: 'Adwaita', name: 'Adwaita', libadwaita: false },
    { id: 'Zed', name: 'alpha zed', libadwaita: true },
    { id: 'Colloid', name: 'Colloid', libadwaita: false },
    { id: 'HighContrast', name: 'HighContrast', libadwaita: false },
  ]);
});

test('buildCatalog: user dir overrides system dir of the same id', () => {
  const cat = buildCatalog({
    themes: [[p('T', ['gtk-3.0/gtk.css', 'index.theme'], metatheme('User T'))], [p('T', ['gtk-3.0/gtk.css', 'index.theme'], metatheme('System T'))]],
    icons: [[p('I', ['index.theme'], iconIndex('User I', 'Directories=a'))], [p('I', ['index.theme'], iconIndex('System I', 'Directories=a'))]],
  });
  assert.equal(cat.list('gtk').find(t => t.id === 'T')?.name, 'User T');
  assert.deepEqual(cat.list('icons'), [{ id: 'I', name: 'User I' }]);
});

test('buildCatalog: a non-qualifying user dir does not hide a qualifying system dir', () => {
  const cat = buildCatalog({ themes: [[p('T', ['gnome-shell/gnome-shell.css'])], [p('T', ['gtk-3.0/gtk.css', 'gtk-4.0/gtk.css'])]], icons: [] });
  assert.deepEqual(cat.list('gtk').find(t => t.id === 'T'), { id: 'T', name: 'T', libadwaita: true });
  assert.deepEqual(cat.list('shell'), [{ id: '', name: 'Default' }, { id: 'T', name: 'T' }]);
});

test('buildCatalog: shell starts with Default', () => {
  const cat = buildCatalog({ themes: [[p('B', ['gnome-shell/gnome-shell.css']), p('A', ['gnome-shell/gnome-shell.css'])]], icons: [] });
  assert.deepEqual(cat.list('shell').map(t => t.id), ['', 'A', 'B']);
});

test('buildCatalog: icons exclude cursor-only, Directories-less, hicolor; cursor = has cursors/', () => {
  const cat = buildCatalog({
    themes: [],
    icons: [[
      p('Adwaita', ['index.theme', 'cursors'], iconIndex('Adwaita', 'Directories=16x16/apps')),
      p('Bibata', ['index.theme', 'cursors'], '[Icon Theme]\nName=Bibata Modern\n'),
      p('default', ['index.theme'], '[Icon Theme]\nInherits=Adwaita\n'),
      p('hicolor', ['index.theme'], iconIndex('Hicolor', 'Directories=16x16/apps')),
      p('bare-cursor', ['cursors']),
      p('noindex', []),
    ]],
  });
  assert.deepEqual(cat.list('icons'), [{ id: 'Adwaita', name: 'Adwaita' }]);
  assert.deepEqual(cat.list('cursor'), [{ id: 'Adwaita', name: 'Adwaita' }, { id: 'bare-cursor', name: 'bare-cursor' }, { id: 'Bibata', name: 'Bibata Modern' }]);
});

test('buildCatalog: list returns copies', () => {
  const cat = buildCatalog({ themes: [], icons: [] });
  cat.list('gtk')[0].name = 'x';
  assert.equal(cat.list('gtk')[0].name, 'Adwaita');
});
