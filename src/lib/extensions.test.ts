import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enableExtensionLists } from './extensions.js';

const UUID = 'user-theme@gnome-shell-extensions.gcampax.github.com';

test('enableExtensionLists: appends to enabled, removes from disabled', () => {
  assert.deepEqual(enableExtensionLists(['a'], ['b', UUID, 'c'], UUID), { enabled: ['a', UUID], disabled: ['b', 'c'] });
});
test('enableExtensionLists: unchanged lists are null', () => {
  assert.deepEqual(enableExtensionLists([UUID, 'a'], ['b'], UUID), { enabled: null, disabled: null });
  assert.deepEqual(enableExtensionLists([], [], UUID), { enabled: [UUID], disabled: null });
});
test('enableExtensionLists: removes every disabled copy, inputs untouched', () => {
  const enabled = ['a'];
  const disabled = [UUID, 'b', UUID];
  assert.deepEqual(enableExtensionLists(enabled, disabled, UUID).disabled, ['b']);
  assert.deepEqual(enabled, ['a']);
  assert.deepEqual(disabled, [UUID, 'b', UUID]);
});
