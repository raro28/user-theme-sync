import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatHour, nightLightSummary, schemeForNightLight } from './nightLight.js';

test('schemeForNightLight: Night Light on asks for dark', () => {
  assert.equal(schemeForNightLight(true, 'light'), 'prefer-dark');
  assert.equal(schemeForNightLight(true, 'dark'), null);
});

test('schemeForNightLight: Night Light off asks for light', () => {
  assert.equal(schemeForNightLight(false, 'dark'), 'default');
  assert.equal(schemeForNightLight(false, 'light'), null);
});

test('formatHour', () => {
  assert.equal(formatHour(20), '20:00');
  assert.equal(formatHour(6.5), '06:30');
  assert.equal(formatHour(17.8924), '17:54');
  assert.equal(formatHour(23.999), '00:00');
  assert.equal(formatHour(24), '00:00');
  assert.equal(formatHour(0), '00:00');
});

test('nightLightSummary', () => {
  const keys = { enabled: true, automatic: false, from: 20, to: 6.25 };
  assert.equal(nightLightSummary({ ...keys, enabled: false }), 'Night Light is off');
  assert.equal(nightLightSummary({ ...keys, enabled: false, automatic: true }), 'Night Light is off');
  assert.equal(nightLightSummary({ ...keys, automatic: true }), 'Sunset to sunrise');
  assert.equal(nightLightSummary(keys), '20:00 – 06:15');
  assert.equal(nightLightSummary({ ...keys, from: 8, to: 8 }), '08:00 – 08:00');
});
