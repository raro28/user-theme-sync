import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNLINKED_ENTRIES, entriesToInspect, linkableEntries, opStillValid, parseLinkRecord, planLinks, serializeLinkRecord, settledRecord,
  type ExistingEntry, type LinkPlanInput, type LinkRecord,
} from './libadwaita.js';

const CFG = '/h/.config/gtk-4.0';
const A = '/usr/share/themes/A/gtk-4.0';
const B = '/h/.themes/B/gtk-4.0';
const absent: ExistingEntry = { kind: 'absent' };
const other: ExistingEntry = { kind: 'other' };
const link = (target: string): ExistingEntry => ({ kind: 'symlink', target });

const fullA = { dir: A, entries: ['gtk.css', 'gtk-dark.css', 'assets', 'windows-assets'] };
const recA: LinkRecord = { assets: `${A}/assets`, 'gtk.css': `${A}/gtk.css`, 'windows-assets': `${A}/windows-assets` };
const linkedA = { assets: link(`${A}/assets`), 'gtk.css': link(`${A}/gtk.css`), 'windows-assets': link(`${A}/windows-assets`) };

const input = (over: Partial<LinkPlanInput>): LinkPlanInput => ({
  enabled: true, configDir: CFG, source: null, record: {}, existing: {}, ...over,
});

test('linkableEntries: all top-level entries except the denylist, sorted', () => {
  assert.deepEqual(linkableEntries(['gtk.css', 'windows-assets', 'gtk-dark.css', 'assets', 'thumbnail.png']),
    ['assets', 'gtk.css', 'thumbnail.png', 'windows-assets']);
  assert.deepEqual(linkableEntries(['settings.ini', 'bookmarks', 'servers', 'gtk-dark.css', 'gtk.css']), ['gtk.css']);
  assert.deepEqual([...UNLINKED_ENTRIES].sort(), ['bookmarks', 'gtk-dark.css', 'servers', 'settings.ini']);
  assert.deepEqual(linkableEntries(['', '.', '..', 'a/b', 'gtk.css']), ['gtk.css']);
});

test('entriesToInspect: record only when disabled; nothing when disabled with an empty record', () => {
  assert.deepEqual(entriesToInspect(false, fullA, {}), []);
  assert.deepEqual(entriesToInspect(false, fullA, { 'gtk.css': `${A}/gtk.css` }), ['gtk.css']);
  assert.deepEqual(entriesToInspect(true, fullA, { old: '/x/old' }), ['assets', 'gtk.css', 'old', 'windows-assets']);
  assert.deepEqual(entriesToInspect(true, null, {}), []);
});

test('parseLinkRecord: drops invalid names, non-absolute targets, bad JSON', () => {
  assert.deepEqual(parseLinkRecord(null), {});
  assert.deepEqual(parseLinkRecord('not json'), {});
  assert.deepEqual(parseLinkRecord('["gtk.css"]'), {});
  assert.deepEqual(parseLinkRecord('{"gtk.css":"/t/gtk.css","../x":"/t/x","a/b":"/t","rel":"t/rel","n":1,"..":"/t"}'),
    { 'gtk.css': '/t/gtk.css' });
});

test('serializeLinkRecord round-trips, keys sorted', () => {
  const text = serializeLinkRecord({ 'gtk.css': '/t/gtk.css', assets: '/t/assets' });
  assert.equal(text, '{\n  "assets": "/t/assets",\n  "gtk.css": "/t/gtk.css"\n}\n');
  assert.deepEqual(parseLinkRecord(text), { assets: '/t/assets', 'gtk.css': '/t/gtk.css' });
});

test('fresh link of every entry except gtk-dark.css; record = what was linked', () => {
  const existing = { assets: absent, 'gtk.css': absent, 'windows-assets': absent };
  assert.deepEqual(planLinks(input({ source: fullA, existing })), {
    status: 'linked', conflicts: [], record: recA,
    ops: [
      { op: 'link', name: 'assets', path: `${CFG}/assets`, target: `${A}/assets` },
      { op: 'link', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${A}/gtk.css` },
      { op: 'link', name: 'windows-assets', path: `${CFG}/windows-assets`, target: `${A}/windows-assets` },
    ],
  });
});

test('already linked: no ops', () => {
  assert.deepEqual(planLinks(input({ source: fullA, record: recA, existing: linkedA })),
    { status: 'linked', conflicts: [], record: recA, ops: [] });
});

test('switch theme: replace recorded links, remove recorded entries the new theme lacks', () => {
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css'] }, record: recA, existing: linkedA }));
  assert.deepEqual(plan.ops, [
    { op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/assets` },
    { op: 'remove', name: 'windows-assets', path: `${CFG}/windows-assets`, expect: `${A}/windows-assets` },
    { op: 'replace', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${B}/gtk.css`, expect: `${A}/gtk.css` },
  ]);
  assert.deepEqual(plan.record, { 'gtk.css': `${B}/gtk.css` });
});

test('disabled: remove recorded links only; record emptied', () => {
  const existing = { 'gtk.css': link(`${A}/gtk.css`) };
  assert.deepEqual(planLinks(input({ enabled: false, source: fullA, record: { 'gtk.css': `${A}/gtk.css` }, existing })), {
    status: 'disabled', conflicts: [], record: {}, ops: [{ op: 'remove', name: 'gtk.css', path: `${CFG}/gtk.css`, expect: `${A}/gtk.css` }],
  });
});

test('disabled with an empty record: no ops even when theme-shaped links exist', () => {
  const existing = { 'gtk.css': link(`${A}/gtk.css`), assets: link('../../.themes/B/gtk-4.0/assets') };
  assert.deepEqual(planLinks(input({ enabled: false, source: fullA, existing })),
    { status: 'disabled', conflicts: [], record: {}, ops: [] });
});

test('unrecorded links pointing into a theme are left alone (conflict, not removed)', () => {
  const existing = { 'gtk.css': link(`${B}/gtk.css`), assets: link('../../.themes/B/gtk-4.0/assets'), 'windows-assets': absent };
  assert.deepEqual(planLinks(input({ source: fullA, existing })),
    { status: 'conflict', conflicts: ['assets', 'gtk.css'], record: {}, ops: [] });
});

test('unrecorded link equal to the wanted target is still foreign', () => {
  const existing = { ...linkedA };
  const plan = planLinks(input({ source: fullA, existing }));
  assert.equal(plan.status, 'conflict');
  assert.deepEqual(plan.ops, []);
});

test('unsupported (theme without gtk-4.0): remove recorded links', () => {
  const plan = planLinks(input({ source: null, record: { assets: `${A}/assets` }, existing: { assets: link(`${A}/assets`) } }));
  assert.deepEqual(plan, {
    status: 'unsupported', conflicts: [], record: {}, ops: [{ op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/assets` }],
  });
});

test('recorded entry changed by the user: dropped from the record, untouched', () => {
  const record = { 'gtk.css': `${A}/gtk.css`, assets: `${A}/assets` };
  const existing = { 'gtk.css': link('/home/x/mine.css'), assets: other };
  assert.deepEqual(planLinks(input({ enabled: false, record, existing })), { status: 'disabled', conflicts: [], record: {}, ops: [] });
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css'] }, record, existing }));
  assert.deepEqual(plan, { status: 'conflict', conflicts: ['gtk.css'], record: {}, ops: [] });
});

test('recorded entry deleted by the user: relinked', () => {
  const plan = planLinks(input({ source: { dir: A, entries: ['gtk.css'] }, record: { 'gtk.css': `${A}/gtk.css` }, existing: { 'gtk.css': absent } }));
  assert.deepEqual(plan.ops, [{ op: 'link', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${A}/gtk.css` }]);
});

test('conflict: a foreign entry blocks all new links; recorded links are removed', () => {
  const record = { 'gtk.css': `${B}/gtk.css` };
  const existing = { 'gtk.css': link(`${B}/gtk.css`), assets: absent, 'windows-assets': other };
  assert.deepEqual(planLinks(input({ source: fullA, record, existing })), {
    status: 'conflict', conflicts: ['windows-assets'], record: {},
    ops: [{ op: 'remove', name: 'gtk.css', path: `${CFG}/gtk.css`, expect: `${B}/gtk.css` }],
  });
});

test('user GTK config files in gtk-4.0 are not conflicts (never linked)', () => {
  const existing = { 'gtk.css': absent, 'settings.ini': other, bookmarks: other, servers: other };
  const plan = planLinks(input({ source: { dir: A, entries: ['gtk.css', 'settings.ini', 'bookmarks', 'servers'] }, existing }));
  assert.equal(plan.status, 'linked');
  assert.deepEqual(plan.ops.map(o => o.name), ['gtk.css']);
});

test('foreign gtk-dark.css is not a conflict (never linked)', () => {
  const existing = { 'gtk.css': absent, 'gtk-dark.css': link('/usr/share/themes/Colloid/gtk-4.0/gtk-dark.css') };
  assert.deepEqual(planLinks(input({ source: { dir: A, entries: ['gtk.css', 'gtk-dark.css'] }, existing })), {
    status: 'linked', conflicts: [], record: { 'gtk.css': `${A}/gtk.css` },
    ops: [{ op: 'link', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${A}/gtk.css` }],
  });
});

test('name missing from existing counts as foreign', () => {
  assert.equal(planLinks(input({ source: { dir: A, entries: ['gtk.css'] } })).status, 'conflict');
  assert.deepEqual(planLinks(input({ enabled: false, record: { 'gtk.css': `${A}/gtk.css` } })).ops, []);
});

test('prototype-named entries are handled as plain names', () => {
  const plan = planLinks(input({ source: { dir: A, entries: ['gtk.css', 'constructor'] }, existing: { 'gtk.css': absent } }));
  assert.deepEqual(plan.conflicts, ['constructor']);
});

test('opStillValid: link needs absent; remove/replace need the expected target', () => {
  const ln = { op: 'link', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${A}/gtk.css` } as const;
  const rm = { op: 'remove', name: 'gtk.css', path: `${CFG}/gtk.css`, expect: `${A}/gtk.css` } as const;
  const rp = { op: 'replace', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${B}/gtk.css`, expect: `${A}/gtk.css` } as const;
  assert.equal(opStillValid(ln, absent), true);
  assert.equal(opStillValid(ln, link(`${A}/gtk.css`)), false);
  assert.equal(opStillValid(ln, other), false);
  for (const op of [rm, rp]) {
    assert.equal(opStillValid(op, link(`${A}/gtk.css`)), true);
    assert.equal(opStillValid(op, link('/home/x/mine.css')), false);
    assert.equal(opStillValid(op, other), false);
    assert.equal(opStillValid(op, absent), false);
  }
});

test('settledRecord: all done = plan.record', () => {
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css', 'extra'] }, record: recA, existing: { ...linkedA, extra: absent } }));
  assert.deepEqual(settledRecord(plan, plan.ops.map(() => 'done')), plan.record);
});

test('settledRecord: per-op outcome', () => {
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css', 'new'] }, record: recA, existing: { ...linkedA, new: absent } }));
  // ops: remove assets, remove windows-assets, replace gtk.css, link new
  assert.deepEqual(plan.ops.map(o => `${o.op} ${o.name}`), ['remove assets', 'remove windows-assets', 'replace gtk.css', 'link new']);
  assert.deepEqual(settledRecord(plan, ['done', 'skipped', 'skipped', 'skipped']), {});
  assert.deepEqual(settledRecord(plan, ['failed']), recA);
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'failed']), { 'gtk.css': `${A}/gtk.css` });
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'done', 'failed']), { 'gtk.css': `${B}/gtk.css` });
});

test('settledRecord: untouched owned entries stay recorded', () => {
  const plan = planLinks(input({ source: { dir: A, entries: ['gtk.css', 'assets'] }, record: { 'gtk.css': `${A}/gtk.css` }, existing: { 'gtk.css': link(`${A}/gtk.css`), assets: absent } }));
  assert.deepEqual(settledRecord(plan, ['not-run']), { 'gtk.css': `${A}/gtk.css` });
  assert.deepEqual(settledRecord(plan, ['done']), { 'gtk.css': `${A}/gtk.css`, assets: `${A}/assets` });
});
