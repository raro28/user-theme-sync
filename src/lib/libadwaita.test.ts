import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNLINKED_ENTRIES, entriesToInspect, intentRecord, linkableEntries, opStillValid, parseLinkRecord, planLinks, serializeLinkRecord,
  settledRecord, stateFileChange,
  type ExistingEntry, type LinkPlanInput, type LinkRecord,
} from './libadwaita.js';

const CFG = '/h/.config/gtk-4.0';
const A = '/usr/share/themes/A/gtk-4.0';
const B = '/h/.themes/B/gtk-4.0';
const absent: ExistingEntry = { kind: 'absent' };
const other: ExistingEntry = { kind: 'other' };
const link = (target: string): ExistingEntry => ({ kind: 'symlink', target });

const fullA = { dir: A, entries: ['gtk.css', 'gtk-dark.css', 'assets', 'windows-assets'] };
type Rec = Record<string, string | string[]>;
/** Record with one target per entry given as a string. */
const rec = (r: Rec): LinkRecord => Object.fromEntries(Object.entries(r).map(([n, t]) => [n, typeof t === 'string' ? [t] : t]));
const recA: Rec = { assets: `${A}/assets`, 'gtk.css': `${A}/gtk.css`, 'windows-assets': `${A}/windows-assets` };
const linkedA = { assets: link(`${A}/assets`), 'gtk.css': link(`${A}/gtk.css`), 'windows-assets': link(`${A}/windows-assets`) };

const input = ({ record = {}, ...over }: Partial<Omit<LinkPlanInput, 'record'>> & { record?: Rec }): LinkPlanInput => ({
  enabled: true, configDir: CFG, source: null, existing: {}, ...over, record: rec(record),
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
  assert.deepEqual(entriesToInspect(false, fullA, rec({ 'gtk.css': `${A}/gtk.css` })), ['gtk.css']);
  assert.deepEqual(entriesToInspect(true, fullA, rec({ old: '/x/old' })), ['assets', 'gtk.css', 'old', 'windows-assets']);
  assert.deepEqual(entriesToInspect(true, null, {}), []);
});

test('parseLinkRecord: drops invalid names, non-absolute targets, bad JSON', () => {
  assert.deepEqual(parseLinkRecord(null), {});
  assert.deepEqual(parseLinkRecord('not json'), {});
  assert.deepEqual(parseLinkRecord('["gtk.css"]'), {});
  assert.deepEqual(parseLinkRecord('{"gtk.css":"/t/gtk.css","../x":"/t/x","a/b":"/t","rel":"t/rel","n":1,"..":"/t"}'),
    rec({ 'gtk.css': '/t/gtk.css' }));
  assert.deepEqual(parseLinkRecord('{"a":["/t/a","/u/a"],"b":["/t/b","rel"],"c":[],"d":[1]}'), rec({ a: ['/t/a', '/u/a'] }));
});

test('serializeLinkRecord round-trips, keys sorted; one target as a string', () => {
  const text = serializeLinkRecord(rec({ 'gtk.css': '/t/gtk.css', assets: ['/t/assets', '/u/assets'] }));
  assert.equal(text, '{\n  "assets": [\n    "/t/assets",\n    "/u/assets"\n  ],\n  "gtk.css": "/t/gtk.css"\n}\n');
  assert.deepEqual(parseLinkRecord(text), rec({ assets: ['/t/assets', '/u/assets'], 'gtk.css': '/t/gtk.css' }));
});

test('fresh link of every entry except gtk-dark.css; record = what was linked', () => {
  const existing = { assets: absent, 'gtk.css': absent, 'windows-assets': absent };
  assert.deepEqual(planLinks(input({ source: fullA, existing })), {
    status: 'linked', conflicts: [], record: rec(recA),
    ops: [
      { op: 'link', name: 'assets', path: `${CFG}/assets`, target: `${A}/assets` },
      { op: 'link', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${A}/gtk.css` },
      { op: 'link', name: 'windows-assets', path: `${CFG}/windows-assets`, target: `${A}/windows-assets` },
    ],
  });
});

test('already linked: no ops', () => {
  assert.deepEqual(planLinks(input({ source: fullA, record: recA, existing: linkedA })),
    { status: 'linked', conflicts: [], record: rec(recA), ops: [] });
});

test('switch theme: replace recorded links, remove recorded entries the new theme lacks', () => {
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css'] }, record: recA, existing: linkedA }));
  assert.deepEqual(plan.ops, [
    { op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/assets` },
    { op: 'remove', name: 'windows-assets', path: `${CFG}/windows-assets`, expect: `${A}/windows-assets` },
    { op: 'replace', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${B}/gtk.css`, expect: `${A}/gtk.css` },
  ]);
  assert.deepEqual(plan.record, rec({ 'gtk.css': `${B}/gtk.css` }));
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
    status: 'linked', conflicts: [], record: rec({ 'gtk.css': `${A}/gtk.css` }),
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
  assert.deepEqual(settledRecord(plan, ['failed']), rec(recA));
  // A failed rename leaves either target: both stay ours.
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'failed']), rec({ 'gtk.css': [`${A}/gtk.css`, `${B}/gtk.css`] }));
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'done', 'failed']), rec({ 'gtk.css': `${B}/gtk.css` }));
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'skipped', 'done']), rec({ new: `${B}/new` }));
});

test('settledRecord: untouched owned entries stay recorded', () => {
  const plan = planLinks(input({ source: { dir: A, entries: ['gtk.css', 'assets'] }, record: { 'gtk.css': `${A}/gtk.css` }, existing: { 'gtk.css': link(`${A}/gtk.css`), assets: absent } }));
  assert.deepEqual(settledRecord(plan, ['not-run']), rec({ 'gtk.css': `${A}/gtk.css` }));
  assert.deepEqual(settledRecord(plan, ['done']), rec({ 'gtk.css': `${A}/gtk.css`, assets: `${A}/assets` }));
});

test('either recorded target of an entry is ours; no op when it already holds the wanted one', () => {
  const record = { 'gtk.css': [`${A}/gtk.css`, `${B}/gtk.css`] };
  const onB = planLinks(input({ source: { dir: B, entries: ['gtk.css'] }, record, existing: { 'gtk.css': link(`${B}/gtk.css`) } }));
  assert.deepEqual(onB, { status: 'linked', conflicts: [], record: rec({ 'gtk.css': `${B}/gtk.css` }), ops: [] });
  const onA = planLinks(input({ source: { dir: B, entries: ['gtk.css'] }, record, existing: { 'gtk.css': link(`${A}/gtk.css`) } }));
  assert.deepEqual(onA.ops, [{ op: 'replace', name: 'gtk.css', path: `${CFG}/gtk.css`, target: `${B}/gtk.css`, expect: `${A}/gtk.css` }]);
  const off = planLinks(input({ enabled: false, record, existing: { 'gtk.css': link(`${B}/gtk.css`) } }));
  assert.deepEqual(off.ops, [{ op: 'remove', name: 'gtk.css', path: `${CFG}/gtk.css`, expect: `${B}/gtk.css` }]);
});

test('intentRecord: previous record plus every link/replace target; removes keep their entry', () => {
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css', 'new'] }, record: recA, existing: { ...linkedA, new: absent } }));
  assert.deepEqual(intentRecord(rec(recA), plan.ops), rec({
    ...recA, 'gtk.css': [`${A}/gtk.css`, `${B}/gtk.css`], new: `${B}/new`,
  }));
  assert.deepEqual(intentRecord(rec(recA), []), rec(recA));
  assert.deepEqual(intentRecord(rec({ x: '/old/x' }), [{ op: 'link', name: 'x', path: `${CFG}/x`, target: '/old/x' }]), rec({ x: '/old/x' }));
});

test('intent record covers every crash point of a sync', () => {
  // Whatever subset of ops ran before a crash, the next plan owns every entry we left.
  const before = rec(recA);
  const plan = planLinks(input({ source: { dir: B, entries: ['gtk.css', 'new'] }, record: recA, existing: { ...linkedA, new: absent } }));
  const intent = intentRecord(before, plan.ops);
  for (let ran = 0; ran <= plan.ops.length; ran++) {
    const existing: Record<string, ExistingEntry> = { ...linkedA, new: absent };
    for (const op of plan.ops.slice(0, ran)) existing[op.name] = op.op === 'remove' ? absent : link(op.target);
    const next = planLinks({ enabled: true, configDir: CFG, source: { dir: B, entries: ['gtk.css', 'new'] }, record: intent, existing });
    assert.equal(next.status, 'linked', `after ${ran} ops`);
    assert.deepEqual(next.record, plan.record, `after ${ran} ops`);
  }
});

test('stateFileChange: corrupt file is rewritten or removed; canonical file left alone', () => {
  const r = rec({ 'gtk.css': '/t/gtk.css' });
  const text = serializeLinkRecord(r);
  assert.equal(stateFileChange(null, {}), null);
  assert.equal(stateFileChange(text, r), null);
  assert.deepEqual(stateFileChange(null, r), { text });
  assert.deepEqual(stateFileChange(text, {}), { text: null });
  assert.deepEqual(parseLinkRecord('{garbage'), {});
  assert.deepEqual(stateFileChange('{garbage', {}), { text: null });
  assert.deepEqual(stateFileChange('{garbage', r), { text });
  assert.deepEqual(stateFileChange('{"gtk.css":"/t/gtk.css","bad":"rel"}', r), { text });
});
