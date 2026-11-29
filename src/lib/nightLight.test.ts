import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatHour, inWindow, manualChange, nextBoundary, reconcile, resolveSchedule, scheduleMode, windowSubtitle, type Hold,
} from './nightLight.js';

test('inWindow: window within a day', () => {
  assert.equal(inWindow(9, 9, 17), true);
  assert.equal(inWindow(12.5, 9, 17), true);
  assert.equal(inWindow(17, 9, 17), false);
  assert.equal(inWindow(8.99, 9, 17), false);
  assert.equal(inWindow(0, 9, 17), false);
});

test('inWindow: window wrapping midnight', () => {
  assert.equal(inWindow(20, 20, 6), true);
  assert.equal(inWindow(23.9, 20, 6), true);
  assert.equal(inWindow(0, 20, 6), true);
  assert.equal(inWindow(5.99, 20, 6), true);
  assert.equal(inWindow(6, 20, 6), false);
  assert.equal(inWindow(12, 20, 6), false);
  assert.equal(inWindow(19.99, 20, 6), false);
});

test('inWindow: from === to is the whole day', () => {
  for (const h of [0, 9, 12, 23.99]) assert.equal(inWindow(h, 9, 9), true);
  assert.equal(inWindow(3, 0, 0), true);
});

test('nextBoundary: hours to the next edge, strictly in the future', () => {
  assert.equal(nextBoundary(12, 20, 6), 8);
  assert.equal(nextBoundary(22, 20, 6), 8);
  assert.equal(nextBoundary(2, 20, 6), 4);
  assert.equal(nextBoundary(6, 20, 6), 14);
  assert.equal(nextBoundary(20, 20, 6), 10);
  assert.equal(nextBoundary(23.5, 0, 12), 0.5);
  assert.equal(nextBoundary(0, 0, 12), 12);
  assert.equal(nextBoundary(5, 9, 17), 4);
  assert.equal(nextBoundary(17, 9, 17), 16);
});

test('nextBoundary: null when from === to', () => {
  assert.equal(nextBoundary(3, 9, 9), null);
});

test('nextBoundary lands on the opposite state of inWindow', () => {
  for (const [from, to] of [[20, 6], [9, 17], [17.89, 6.8], [0, 12]] as const) {
    for (let h = 0; h < 24; h += 0.25) {
      const d = nextBoundary(h, from, to)!;
      assert.ok(d > 0 && d <= 24);
      const later = (h + d + 1e-6) % 24;
      assert.notEqual(inWindow(later, from, to), inWindow(h, from, to), `${from}-${to} at ${h}`);
    }
  }
});

test('scheduleMode', () => {
  assert.equal(scheduleMode(21, { from: 20, to: 6 }), 'dark');
  assert.equal(scheduleMode(12, { from: 20, to: 6 }), 'light');
});

test('resolveSchedule: manual keys', () => {
  assert.deepEqual(resolveSchedule({ automatic: false, from: 20, to: 6 }, null), { from: 20, to: 6 });
  assert.deepEqual(resolveSchedule({ automatic: false, from: 24, to: 6 }, { sunrise: 7, sunset: 18 }), { from: 0, to: 6 });
});

test('resolveSchedule: automatic uses sunset to sunrise', () => {
  assert.deepEqual(resolveSchedule({ automatic: true, from: 20, to: 6 }, { sunrise: 6.8, sunset: 17.9 }), { from: 17.9, to: 6.8 });
});

test('resolveSchedule: automatic without usable sun times falls back to the manual keys', () => {
  const keys = { automatic: true, from: 21, to: 5 };
  assert.deepEqual(resolveSchedule(keys, { sunrise: -1, sunset: -1 }), { from: 21, to: 5 });
  assert.deepEqual(resolveSchedule(keys, { sunrise: 6.8, sunset: -1 }), { from: 21, to: 5 });
  assert.deepEqual(resolveSchedule(keys, { sunrise: NaN, sunset: 18 }), { from: 21, to: 5 });
});

test('resolveSchedule: automatic with the service absent has no schedule', () => {
  assert.equal(resolveSchedule({ automatic: true, from: 20, to: 6 }, null), null);
});

test('formatHour', () => {
  assert.equal(formatHour(20), '20:00');
  assert.equal(formatHour(6.5), '06:30');
  assert.equal(formatHour(17.8924), '17:54');
  assert.equal(formatHour(23.999), '00:00');
  assert.equal(formatHour(24), '00:00');
  assert.equal(formatHour(0), '00:00');
});

test('windowSubtitle', () => {
  assert.equal(windowSubtitle({ automatic: true, from: 20, to: 6 }), 'Dark style from sunset to sunrise');
  assert.equal(windowSubtitle({ automatic: false, from: 20, to: 6.25 }), 'Dark style from 20:00 to 06:15');
  assert.equal(windowSubtitle({ automatic: false, from: 8, to: 8 }), 'Dark style all day');
});

const H = 3_600_000;

test('manualChange: a value equal to the scheduled mode holds nothing', () => {
  assert.equal(manualChange(null, 'dark', 'dark', 0, 5), null);
  const old: Hold = { scheduled: 'dark', until: 5 * H };
  assert.equal(manualChange(old, 'dark', 'dark', H, 4), null);
});

test('manualChange: differing value holds until the next edge', () => {
  assert.deepEqual(manualChange(null, 'dark', 'light', 10 * H, 2), { scheduled: 'dark', until: 12 * H });
});

test('manualChange: repeated change keeps the earlier hold', () => {
  const old: Hold = { scheduled: 'dark', until: 12 * H };
  assert.equal(manualChange(old, 'dark', 'light', 11 * H, 1), old);
});

test('manualChange: stale hold of another scheduled mode or past its end is replaced', () => {
  const old: Hold = { scheduled: 'light', until: 12 * H };
  assert.deepEqual(manualChange(old, 'dark', 'light', 11 * H, 3), { scheduled: 'dark', until: 14 * H });
  assert.deepEqual(manualChange({ scheduled: 'dark', until: 10 * H }, 'dark', 'light', 11 * H, 3), { scheduled: 'dark', until: 14 * H });
});

test('manualChange: no edge (from === to) holds forever', () => {
  assert.deepEqual(manualChange(null, 'dark', 'light', 0, null), { scheduled: 'dark', until: Infinity });
});

test('reconcile: no hold, current differs: write the scheduled mode', () => {
  assert.deepEqual(reconcile(null, 'dark', 'light', 0), { hold: null, write: 'dark' });
  assert.deepEqual(reconcile(null, 'light', 'dark', 0), { hold: null, write: 'light' });
});

test('reconcile: no hold, current equals scheduled: nothing', () => {
  assert.deepEqual(reconcile(null, 'dark', 'dark', 0), { hold: null, write: null });
});

test('reconcile: hold is kept while the schedule is unchanged', () => {
  const hold: Hold = { scheduled: 'dark', until: 12 * H };
  assert.deepEqual(reconcile(hold, 'dark', 'light', 11 * H), { hold, write: null });
});

test('reconcile: hold ends at the edge, schedule resumes', () => {
  const hold: Hold = { scheduled: 'dark', until: 12 * H };
  assert.deepEqual(reconcile(hold, 'light', 'light', 12 * H), { hold: null, write: null });
  assert.deepEqual(reconcile(hold, 'light', 'dark', 12 * H), { hold: null, write: 'light' });
});

test('reconcile: hold ends when its time has passed even if the scheduled mode is the same again (slept through two edges)', () => {
  const hold: Hold = { scheduled: 'dark', until: 12 * H };
  assert.deepEqual(reconcile(hold, 'dark', 'light', 40 * H), { hold: null, write: 'dark' });
});

test('reconcile: hold with current already scheduled is dropped', () => {
  assert.deepEqual(reconcile({ scheduled: 'dark', until: 12 * H }, 'dark', 'dark', H), { hold: null, write: null });
});

test('full day: manual flip at 22:00 held to 06:00, then resumed; night light off changes nothing', () => {
  const sched = { from: 20, to: 6 };
  const at = (h: number) => h * H;
  let hold: Hold | null = null;
  let current: 'light' | 'dark' = 'light';
  // 20:00 edge: write dark.
  let r = reconcile(hold, scheduleMode(20, sched), current, at(20));
  assert.equal(r.write, 'dark');
  current = 'dark';
  hold = manualChange(r.hold, 'dark', current, at(20), nextBoundary(20, 20, 6));
  assert.equal(hold, null);
  // 22:00: user flips to light.
  current = 'light';
  hold = manualChange(hold, scheduleMode(22, sched), current, at(22), nextBoundary(22, 20, 6));
  assert.deepEqual(hold, { scheduled: 'dark', until: at(30) });
  // 23:00 and 05:59 re-evaluations: held.
  for (const h of [23, 29.99]) {
    r = reconcile(hold, scheduleMode(h % 24, sched), current, at(h));
    assert.equal(r.write, null);
    hold = r.hold;
  }
  // 06:00: schedule says light, current is light.
  r = reconcile(hold, scheduleMode(6, sched), current, at(30));
  assert.deepEqual(r, { hold: null, write: null });
});
