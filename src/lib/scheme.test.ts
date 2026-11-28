import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeForScheme } from './scheme.js';

test('modeForScheme: prefer-dark -> dark', () => {
  assert.equal(modeForScheme('prefer-dark'), 'dark');
});
test('modeForScheme: default, prefer-light, unknown -> light', () => {
  assert.equal(modeForScheme('default'), 'light');
  assert.equal(modeForScheme('prefer-light'), 'light');
  assert.equal(modeForScheme(''), 'light');
});
