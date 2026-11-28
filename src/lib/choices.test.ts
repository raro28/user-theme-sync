import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHELL_THEME, type ThemeInfo } from './catalog.js';
import { DONT_CHANGE, themeChoices } from './choices.js';

const A: ThemeInfo = { id: 'A', name: 'Theme A', libadwaita: true };
const B: ThemeInfo = { id: 'B', name: 'Theme B' };

test('themeChoices: gtk, icons, cursor start with Don’t change (id \'\')', () => {
  for (const target of ['gtk', 'icons', 'cursor'] as const) {
    assert.deepEqual(themeChoices(target, [A, B]), [DONT_CHANGE, A, B]);
    assert.equal(themeChoices(target, [A])[0].id, '');
    assert.equal(themeChoices(target, [A])[0].name, 'Don’t change');
  }
});
test('themeChoices: empty catalog list -> only Don’t change', () => {
  assert.deepEqual(themeChoices('icons', []), [DONT_CHANGE]);
});
test('themeChoices: shell keeps Default as the \'\' item, no Don’t change', () => {
  const items = themeChoices('shell', [DEFAULT_SHELL_THEME, A, B]);
  assert.deepEqual(items, [DEFAULT_SHELL_THEME, A, B]);
  assert.ok(!items.some(t => t.name === DONT_CHANGE.name));
});
test('themeChoices: shell without a \'\' item gets Default first', () => {
  assert.deepEqual(themeChoices('shell', [A, B]), [DEFAULT_SHELL_THEME, A, B]);
});
test('themeChoices: exactly one \'\' item, first; others keep order', () => {
  const stray: ThemeInfo = { id: '', name: 'stray' };
  for (const target of ['gtk', 'shell'] as const) {
    const items = themeChoices(target, [B, stray, A]);
    assert.equal(items.filter(t => t.id === '').length, 1);
    assert.equal(items[0].id, '');
    assert.deepEqual(items.slice(1), [B, A]);
  }
});
test('themeChoices: returns copies', () => {
  const items = themeChoices('gtk', [A]);
  items[0].name = 'x';
  items[1].name = 'x';
  assert.equal(DONT_CHANGE.name, 'Don’t change');
  assert.equal(A.name, 'Theme A');
});
