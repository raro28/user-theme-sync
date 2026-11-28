import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectOfKeyChange, planApply, splitDeferred, type SettingsSnapshot } from './plan.js';
import { parseSettingsKey, settingsKey } from './targets.js';

const snap: SettingsSnapshot = {
  gtk: { enabled: true, light: 'Colloid', dark: 'Colloid-Dark' },
  icons: { enabled: true, light: 'Papirus-Light', dark: '' },
  cursor: { enabled: false, light: 'Qogir', dark: 'Qogir-Dark' },
  shell: { enabled: true, light: 'Colloid', dark: 'Colloid-Dark' },
};

test('planApply dark: enabled targets with non-empty values', () => {
  assert.deepEqual(planApply('dark', snap), [
    { target: 'gtk', schema: 'org.gnome.desktop.interface', key: 'gtk-theme', value: 'Colloid-Dark' },
    { target: 'shell', schema: 'org.gnome.shell.extensions.user-theme', key: 'name', value: 'Colloid-Dark' },
  ]);
});

test('planApply light', () => {
  assert.deepEqual(planApply('light', snap).map(w => [w.key, w.value]), [
    ['gtk-theme', 'Colloid'], ['icon-theme', 'Papirus-Light'], ['name', 'Colloid'],
  ]);
});

test('planApply: empty shell value is Default and is written; empty gtk/icons/cursor are skipped', () => {
  const empty: SettingsSnapshot = {
    gtk: { enabled: true, light: '', dark: '' },
    icons: { enabled: true, light: '', dark: '' },
    cursor: { enabled: true, light: '', dark: '' },
    shell: { enabled: true, light: '', dark: 'Colloid-Dark' },
  };
  assert.deepEqual(planApply('light', empty), [
    { target: 'shell', schema: 'org.gnome.shell.extensions.user-theme', key: 'name', value: '' },
  ]);
  assert.deepEqual(planApply('light', { ...empty, shell: { enabled: false, light: '', dark: '' } }), []);
});

test('planApply restricted to targets', () => {
  assert.deepEqual(planApply('light', snap, ['icons', 'cursor']).map(w => w.target), ['icons']);
});

test('settingsKey / parseSettingsKey keep the schema key names', () => {
  assert.equal(settingsKey('gtk', 'enabled'), 'gtk-theme-enabled');
  assert.equal(settingsKey('icons', 'dark'), 'icon-theme-dark');
  assert.equal(settingsKey('cursor', 'light'), 'cursor-theme-light');
  assert.equal(settingsKey('shell', 'dark'), 'shell-theme-dark');
  assert.deepEqual(parseSettingsKey('shell-theme-light'), { target: 'shell', field: 'light' });
  assert.equal(parseSettingsKey('libadwaita-enabled'), null);
});

test('effectOfKeyChange', () => {
  assert.deepEqual(effectOfKeyChange('icon-theme-dark', 'dark'), { targets: ['icons'], libadwaita: false });
  assert.deepEqual(effectOfKeyChange('icon-theme-light', 'dark'), { targets: [], libadwaita: false });
  assert.deepEqual(effectOfKeyChange('cursor-theme-enabled', 'light'), { targets: ['cursor'], libadwaita: false });
  assert.deepEqual(effectOfKeyChange('gtk-theme-light', 'light'), { targets: ['gtk'], libadwaita: true });
  assert.deepEqual(effectOfKeyChange('gtk-theme-dark', 'light'), { targets: [], libadwaita: false });
  assert.deepEqual(effectOfKeyChange('gtk-theme-enabled', 'light'), { targets: ['gtk'], libadwaita: false });
  assert.deepEqual(effectOfKeyChange('libadwaita-enabled', 'dark'), { targets: [], libadwaita: true });
  assert.deepEqual(effectOfKeyChange('unknown', 'dark'), { targets: [], libadwaita: false });
});

test('splitDeferred: shell held, everything else now', () => {
  assert.deepEqual(splitDeferred(['gtk', 'icons', 'cursor', 'shell'], false), { now: ['gtk', 'icons', 'cursor', 'shell'], deferred: [] });
  assert.deepEqual(splitDeferred(['gtk', 'icons', 'cursor', 'shell'], true), { now: ['gtk', 'icons', 'cursor'], deferred: ['shell'] });
  assert.deepEqual(splitDeferred(['icons'], true), { now: ['icons'], deferred: [] });
  assert.deepEqual(splitDeferred(['shell'], true), { now: [], deferred: ['shell'] });
});
