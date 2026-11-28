import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enableExtensionLists, extensionProblem, extensionRunState, userThemesBannerKind, type UserThemesStatus } from './extensions.js';

const UUID = 'user-theme@gnome-shell-extensions.gcampax.github.com';

test('extensionRunState: ACTIVE, ERROR/OUT_OF_DATE, other, not reported', () => {
  assert.equal(extensionRunState(1), 'active');
  assert.equal(extensionRunState(3), 'failed');
  assert.equal(extensionRunState(4), 'failed');
  for (const s of [2, 5, 6, 7, 8, 99]) assert.equal(extensionRunState(s), 'inactive');
  assert.equal(extensionRunState(null), 'unknown');
});

const ut = (p: Partial<UserThemesStatus>): UserThemesStatus => ({ installed: true, enabled: true, state: 'active', ...p });

test('userThemesBannerKind: hidden while the shell target is off', () => {
  for (const s of [ut({}), ut({ installed: false }), ut({ enabled: false, state: 'inactive' }), ut({ state: 'failed' })])
    assert.equal(userThemesBannerKind(false, s), 'hidden');
});
test('userThemesBannerKind: shell target on', () => {
  assert.equal(userThemesBannerKind(true, ut({})), 'hidden');
  assert.equal(userThemesBannerKind(true, ut({ installed: false, enabled: false, state: 'unknown' })), 'not-installed');
  assert.equal(userThemesBannerKind(true, ut({ state: 'failed' })), 'failed');
  assert.equal(userThemesBannerKind(true, ut({ enabled: false, state: 'failed' })), 'failed');
  assert.equal(userThemesBannerKind(true, ut({ enabled: false, state: 'inactive' })), 'disabled');
  assert.equal(userThemesBannerKind(true, ut({ enabled: false, state: 'unknown' })), 'disabled');
  assert.equal(userThemesBannerKind(true, ut({ state: 'inactive' })), 'not-running');
  assert.equal(userThemesBannerKind(true, ut({ state: 'unknown' })), 'hidden');
});
test('extensionProblem', () => {
  assert.equal(extensionProblem(ut({})), 'ok');
  assert.equal(extensionProblem(ut({ installed: false, enabled: false, state: 'unknown' })), 'not-installed');
  assert.equal(extensionProblem(ut({ installed: false, state: 'active' })), 'not-installed');
  assert.equal(extensionProblem(ut({ state: 'failed' })), 'failed');
  assert.equal(extensionProblem(ut({ enabled: false, state: 'inactive' })), 'disabled');
  assert.equal(extensionProblem(ut({ enabled: false, state: 'unknown' })), 'disabled');
  assert.equal(extensionProblem(ut({ enabled: false, state: 'active' })), 'ok');
  assert.equal(extensionProblem(ut({ state: 'inactive' })), 'not-running');
  assert.equal(extensionProblem(ut({ state: 'unknown' })), 'ok');
});
test('userThemesBannerKind: ACTIVE hides it even before enabled-extensions catches up', () => {
  assert.equal(userThemesBannerKind(true, ut({ enabled: false, state: 'active' })), 'hidden');
});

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
