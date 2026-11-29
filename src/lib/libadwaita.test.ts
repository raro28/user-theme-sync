import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GTK_CSS, entriesToInspect, fileMark, gtkCssText, intentRecord, modeCssText, opStillValid, parseRecord, planOverride, serializeRecord,
  settledRecord, stateFileChange,
  type EntryOp, type ExistingEntry, type ModeFileInput, type OverrideInput, type OwnRecord,
} from './libadwaita.js';
import type { Mode } from './scheme.js';

const CFG = '/h/.config/gtk-4.0';
const ST = '/h/.local/state/user-theme-sync';
const A = '/usr/share/themes/A/gtk-4.0';
const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);
const OURS = { text: 'OURS', mark: fileMark(H1) };
const absent: ExistingEntry = { kind: 'absent' };
const other: ExistingEntry = { kind: 'other' };
const link = (target: string): ExistingEntry => ({ kind: 'symlink', target });
const file = (sha256: string): ExistingEntry => ({ kind: 'file', sha256 });
const uri = (theme: string) => `file:///usr/share/themes/${theme}/gtk-4.0/gtk.css`;

type Rec = Record<string, string | string[]>;
/** Record with one mark per entry given as a string. */
const rec = (r: Rec): OwnRecord => Object.fromEntries(Object.entries(r).map(([n, t]) => [n, typeof t === 'string' ? [t] : t]));
/** 0.2.0 record and links for theme A. */
const recA: Rec = { assets: `${A}/assets`, 'gtk.css': `${A}/gtk.css`, 'windows-assets': `${A}/windows-assets` };
const linkedA = { assets: link(`${A}/assets`), 'gtk.css': link(`${A}/gtk.css`), 'windows-assets': link(`${A}/windows-assets`) };

const modeFile = (mode: Mode, theme: string | null, onDisk: string | null): ModeFileInput =>
  ({ path: `${ST}/${mode}.css`, theme: theme ?? 'NoGtk4', themeCssUri: theme === null ? null : uri(theme), onDisk });
/** Per-mode files already holding light=L, dark=D. */
const settledModes = { light: modeFile('light', 'L', modeCssText(uri('L'))), dark: modeFile('dark', 'D', modeCssText(uri('D'))) };
const noModes = { light: modeFile('light', 'L', null), dark: modeFile('dark', 'D', null) };
const both = { light: true, dark: true };

const input = ({ record = {}, ...over }: Partial<Omit<OverrideInput, 'record'>> & { record?: Rec }): OverrideInput => ({
  enabled: true, configDir: CFG, gtkCss: OURS, existing: {}, modes: noModes, ...over, record: rec(record),
});
const writeGtkCss = (expect: string | null) => ({ op: 'write', name: GTK_CSS, path: `${CFG}/gtk.css`, text: 'OURS', mark: OURS.mark, expect });
const writeMode = (mode: Mode, theme: string) =>
  ({ op: 'write-mode', mode, path: `${ST}/${mode}.css`, text: modeCssText(uri(theme)), theme, themed: true });

test('gtkCssText: one import per mode under its media query; fixed text', () => {
  const text = gtkCssText({ light: 'file:///s/light.css', dark: 'file:///s/dark.css' });
  assert.match(text, /^\/\* .* \*\/\n/);
  assert.equal(text.split('\n').slice(1).join('\n'),
    '@media (prefers-color-scheme: light) { @import url("file:///s/light.css"); }\n'
    + '@media (prefers-color-scheme: dark) { @import url("file:///s/dark.css"); }\n');
});

test('modeCssText: import of the theme stylesheet, or empty; quotes and backslashes escaped', () => {
  assert.equal(modeCssText('file:///t/A/gtk-4.0/gtk.css'), '@import url("file:///t/A/gtk-4.0/gtk.css");\n');
  assert.equal(modeCssText(null), '');
  assert.equal(modeCssText('file:///a"b\\c'), '@import url("file:///a\\"b\\\\c");\n');
});

test('entriesToInspect: record, plus gtk.css when enabled', () => {
  assert.deepEqual(entriesToInspect(false, {}), []);
  assert.deepEqual(entriesToInspect(false, rec({ assets: `${A}/assets` })), ['assets']);
  assert.deepEqual(entriesToInspect(true, rec(recA)), ['assets', 'gtk.css', 'windows-assets']);
  assert.deepEqual(entriesToInspect(true, {}), ['gtk.css']);
});

test('parseRecord: symlink targets and file hashes; drops invalid names, marks, bad JSON', () => {
  assert.deepEqual(parseRecord(null), {});
  assert.deepEqual(parseRecord('not json'), {});
  assert.deepEqual(parseRecord('["gtk.css"]'), {});
  assert.deepEqual(parseRecord('{"gtk.css":"/t/gtk.css","../x":"/t/x","a/b":"/t","rel":"t/rel","n":1,"..":"/t"}'),
    rec({ 'gtk.css': '/t/gtk.css' }));
  assert.deepEqual(parseRecord('{"a":["/t/a","/u/a"],"b":["/t/b","rel"],"c":[],"d":[1]}'), rec({ a: ['/t/a', '/u/a'] }));
  assert.deepEqual(parseRecord(`{"gtk.css":["/t/gtk.css","sha256:${H1}"],"x":"sha256:abc","y":"sha256:${H1.toUpperCase()}"}`),
    rec({ 'gtk.css': ['/t/gtk.css', `sha256:${H1}`] }));
});

test('serializeRecord round-trips, keys sorted; one mark as a string', () => {
  const r = rec({ 'gtk.css': `sha256:${H1}`, assets: ['/t/assets', '/u/assets'] });
  const text = serializeRecord(r);
  assert.equal(text, `{\n  "assets": [\n    "/t/assets",\n    "/u/assets"\n  ],\n  "gtk.css": "sha256:${H1}"\n}\n`);
  assert.deepEqual(parseRecord(text), r);
});

test('fresh enable: per-mode files, then gtk.css; record = gtk.css hash only', () => {
  const modes = { light: modeFile('light', 'L', null), dark: modeFile('dark', null, null) };
  assert.deepEqual(planOverride(input({ modes, existing: { 'gtk.css': absent } })), {
    status: 'active', conflicts: [], record: rec({ 'gtk.css': OURS.mark }), themed: { light: true, dark: false },
    ops: [
      writeMode('light', 'L'),
      { op: 'write-mode', mode: 'dark', path: `${ST}/dark.css`, text: '', theme: 'NoGtk4', themed: false },
      writeGtkCss(null),
    ],
  });
});

test('already active: no ops; a mode theme change rewrites only that per-mode file', () => {
  const existing = { 'gtk.css': file(H1) };
  assert.deepEqual(planOverride(input({ record: { 'gtk.css': OURS.mark }, existing, modes: settledModes })),
    { status: 'active', conflicts: [], record: rec({ 'gtk.css': OURS.mark }), themed: both, ops: [] });
  const modes = { ...settledModes, dark: modeFile('dark', 'D2', modeCssText(uri('D'))) };
  assert.deepEqual(planOverride(input({ record: { 'gtk.css': OURS.mark }, existing, modes })).ops, [writeMode('dark', 'D2')]);
});

test('an empty per-mode file already empty needs no write', () => {
  const modes = { ...settledModes, dark: modeFile('dark', null, '') };
  assert.deepEqual(planOverride(input({ record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': file(H1) }, modes })).ops, []);
});

test('our gtk.css with an older text (other recorded hash) is rewritten in place', () => {
  const plan = planOverride(input({ record: { 'gtk.css': fileMark(H2) }, existing: { 'gtk.css': file(H2) }, modes: settledModes }));
  assert.deepEqual(plan.ops, [writeGtkCss(fileMark(H2))]);
});

test('migration from 0.2.0: recorded links removed, recorded gtk.css link replaced by our file', () => {
  const plan = planOverride(input({ record: recA, existing: linkedA, modes: settledModes }));
  assert.deepEqual(plan, {
    status: 'active', conflicts: [], record: rec({ 'gtk.css': OURS.mark }), themed: both,
    ops: [
      { op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/assets` },
      { op: 'remove', name: 'windows-assets', path: `${CFG}/windows-assets`, expect: `${A}/windows-assets` },
      writeGtkCss(`${A}/gtk.css`),
    ],
  });
});

test('migration: recorded links changed by the user and unrecorded entries are left alone', () => {
  const existing = { 'gtk.css': link(`${A}/gtk.css`), assets: link('/home/x/assets'), 'windows-assets': other };
  const plan = planOverride(input({ record: recA, existing, modes: settledModes }));
  assert.deepEqual(plan.ops, [writeGtkCss(`${A}/gtk.css`)]);
  assert.deepEqual(entriesToInspect(true, rec(recA)), ['assets', 'gtk.css', 'windows-assets']);
});

test('migration with the override off: recorded links removed, nothing written', () => {
  assert.deepEqual(planOverride(input({ enabled: false, record: recA, existing: linkedA })), {
    status: 'disabled', conflicts: [], record: {}, themed: both,
    ops: ['assets', 'gtk.css', 'windows-assets'].map(n => ({ op: 'remove', name: n, path: `${CFG}/${n}`, expect: `${A}/${n}` })),
  });
});

test('foreign gtk.css (file, symlink, dir, recorded mark but other text): conflict, untouched; per-mode files kept', () => {
  for (const occupant of [file(H2), link('/home/x/mine.css'), other, link(`${A}/gtk.css`)]) {
    const plan = planOverride(input({ existing: { 'gtk.css': occupant }, modes: settledModes }));
    assert.deepEqual(plan, { status: 'conflict', conflicts: ['gtk.css'], record: {}, themed: both, ops: [] }, JSON.stringify(occupant));
  }
  const plan = planOverride(input({ record: { 'gtk.css': OURS.mark, assets: `${A}/assets` },
    existing: { 'gtk.css': file(H2), assets: link(`${A}/assets`) } }));
  assert.deepEqual(plan, {
    status: 'conflict', conflicts: ['gtk.css'], record: {}, themed: both,
    ops: [{ op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/assets` }, writeMode('light', 'L'), writeMode('dark', 'D')],
  });
});

test('conflict (user edited our gtk.css): per-mode files still follow theme changes', () => {
  const modes = { ...settledModes, dark: modeFile('dark', 'D2', modeCssText(uri('D'))) };
  const plan = planOverride(input({ record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': file(H2) }, modes }));
  assert.equal(plan.status, 'conflict');
  assert.deepEqual(plan.ops, [writeMode('dark', 'D2')]);
});

test('adoption: an unrecorded regular gtk.css with exactly our text is ours (lost, cleared or corrupt record)', () => {
  const records: Rec[] = [{}, { 'gtk.css': fileMark(H2) }, { 'gtk.css': '/old/gtk.css' }];
  for (const record of records) {
    assert.deepEqual(planOverride(input({ record, existing: { 'gtk.css': file(H1) }, modes: settledModes })),
      { status: 'active', conflicts: [], record: rec({ 'gtk.css': OURS.mark }), themed: both, ops: [] }, JSON.stringify(record));
  }
  // Cleared state dir: record and per-mode files gone; the per-mode files are written again.
  const cleared = planOverride(input({ existing: { 'gtk.css': file(H1) }, modes: noModes }));
  assert.deepEqual([cleared.status, cleared.ops, cleared.record], ['active', [writeMode('light', 'L'), writeMode('dark', 'D')], rec({ 'gtk.css': OURS.mark })]);
  assert.deepEqual(intentRecord({}, cleared.ops), {});
  assert.deepEqual(settledRecord(cleared, cleared.ops.map(() => 'done')), rec({ 'gtk.css': OURS.mark }));
  // Not while disabled: gtk.css is then not even inspected unless recorded.
  assert.deepEqual(entriesToInspect(false, {}), []);
  assert.deepEqual(planOverride(input({ enabled: false, existing: { 'gtk.css': file(H1) } })).ops, []);
});

test('disabled: remove our gtk.css (hash match only) and the per-mode files', () => {
  assert.deepEqual(planOverride(input({ enabled: false, record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': file(H1) }, modes: settledModes })), {
    status: 'disabled', conflicts: [], record: {}, themed: both,
    ops: [
      { op: 'remove', name: 'gtk.css', path: `${CFG}/gtk.css`, expect: OURS.mark },
      { op: 'remove-mode', mode: 'light', path: `${ST}/light.css` },
      { op: 'remove-mode', mode: 'dark', path: `${ST}/dark.css` },
    ],
  });
  const edited = planOverride(input({ enabled: false, record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': file(H2) } }));
  assert.deepEqual(edited, { status: 'disabled', conflicts: [], record: {}, themed: both, ops: [] });
});

test('disabled with an empty record and no per-mode files: no ops', () => {
  assert.deepEqual(planOverride(input({ enabled: false })), { status: 'disabled', conflicts: [], record: {}, themed: both, ops: [] });
});

test('recorded gtk.css deleted by the user: written again', () => {
  const plan = planOverride(input({ record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': absent }, modes: settledModes }));
  assert.deepEqual(plan.ops, [writeGtkCss(null)]);
});

test('name missing from existing counts as foreign', () => {
  assert.equal(planOverride(input({})).status, 'conflict');
  assert.deepEqual(planOverride(input({ enabled: false, record: { 'gtk.css': OURS.mark } })).ops, []);
});

test('prototype-named recorded entries are handled as plain names', () => {
  const plan = planOverride(input({ record: { constructor: '/t/c' }, existing: { constructor: link('/t/c'), 'gtk.css': absent }, modes: settledModes }));
  assert.deepEqual(plan.ops.map(o => o.op), ['remove', 'write']);
});

test('opStillValid: write with null expect needs absent; otherwise the expected mark', () => {
  const fresh: EntryOp = { op: 'write', name: GTK_CSS, path: `${CFG}/gtk.css`, text: 'OURS', mark: OURS.mark, expect: null };
  assert.equal(opStillValid(fresh, absent), true);
  assert.equal(opStillValid(fresh, file(H1)), false);
  assert.equal(opStillValid(fresh, other), false);
  const replace: EntryOp = { ...fresh, expect: `${A}/gtk.css` };
  const rmLink: EntryOp = { op: 'remove', name: 'assets', path: `${CFG}/assets`, expect: `${A}/gtk.css` };
  for (const op of [replace, rmLink]) {
    assert.equal(opStillValid(op, link(`${A}/gtk.css`)), true);
    assert.equal(opStillValid(op, link('/home/x/mine.css')), false);
    assert.equal(opStillValid(op, other), false);
    assert.equal(opStillValid(op, absent), false);
  }
  const rmFile: EntryOp = { op: 'remove', name: GTK_CSS, path: `${CFG}/gtk.css`, expect: OURS.mark };
  assert.equal(opStillValid(rmFile, file(H1)), true);
  assert.equal(opStillValid(rmFile, file(H2)), false);
  assert.equal(opStillValid(rmFile, link(OURS.mark)), false);
});

test('settledRecord: all done = plan.record; per-op outcomes', () => {
  const plan = planOverride(input({ record: recA, existing: linkedA, modes: noModes }));
  // remove assets, remove windows-assets, write-mode light, write-mode dark, write gtk.css
  assert.deepEqual(plan.ops.map(o => o.op), ['remove', 'remove', 'write-mode', 'write-mode', 'write']);
  assert.deepEqual(settledRecord(plan, plan.ops.map(() => 'done')), plan.record);
  assert.deepEqual(settledRecord(plan, ['failed']), rec(recA));
  assert.deepEqual(settledRecord(plan, ['done', 'skipped', 'failed']), rec({ 'gtk.css': `${A}/gtk.css` }));
  // A failed write may have replaced the entry or not: both stay ours.
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'done', 'done', 'failed']), rec({ 'gtk.css': [`${A}/gtk.css`, OURS.mark] }));
  assert.deepEqual(settledRecord(plan, ['done', 'done', 'done', 'done', 'skipped']), {});
  const fresh = planOverride(input({ existing: { 'gtk.css': absent }, modes: settledModes }));
  assert.deepEqual(settledRecord(fresh, ['failed']), rec({ 'gtk.css': OURS.mark }));
  assert.deepEqual(settledRecord(fresh, ['not-run']), {});
});

test('settledRecord: untouched owned gtk.css stays recorded', () => {
  const modes = { ...settledModes, dark: modeFile('dark', 'D2', null) };
  const plan = planOverride(input({ record: { 'gtk.css': OURS.mark }, existing: { 'gtk.css': file(H1) }, modes }));
  assert.deepEqual(settledRecord(plan, ['failed']), rec({ 'gtk.css': OURS.mark }));
});

test('intentRecord: previous record plus every write mark; removes keep their entry', () => {
  const plan = planOverride(input({ record: recA, existing: linkedA, modes: settledModes }));
  assert.deepEqual(intentRecord(rec(recA), plan.ops), rec({ ...recA, 'gtk.css': [`${A}/gtk.css`, OURS.mark] }));
  assert.deepEqual(intentRecord(rec(recA), []), rec(recA));
  assert.deepEqual(intentRecord(rec({ 'gtk.css': OURS.mark }), [writeGtkCss(OURS.mark) as EntryOp]), rec({ 'gtk.css': OURS.mark }));
});

test('intent record covers every crash point of a migration', () => {
  const plan = planOverride(input({ record: recA, existing: linkedA, modes: noModes }));
  const intent = intentRecord(rec(recA), plan.ops);
  for (let ran = 0; ran <= plan.ops.length; ran++) {
    const existing: Record<string, ExistingEntry> = { ...linkedA };
    const modes: Record<Mode, ModeFileInput> = { ...noModes };
    for (const op of plan.ops.slice(0, ran)) {
      if (op.op === 'remove') existing[op.name] = absent;
      else if (op.op === 'write') existing[op.name] = file(H1);
      else if (op.op === 'write-mode') modes[op.mode] = { ...modes[op.mode], onDisk: op.text };
    }
    const next = planOverride({ enabled: true, configDir: CFG, gtkCss: OURS, record: intent, existing, modes });
    assert.equal(next.status, 'active', `after ${ran} ops`);
    assert.deepEqual(next.record, plan.record, `after ${ran} ops`);
    const off = planOverride({ enabled: false, configDir: CFG, gtkCss: OURS, record: intent, existing, modes });
    assert.deepEqual(off.ops.filter(o => o.op === 'remove').map(o => o.name).sort(),
      Object.keys(existing).filter(n => existing[n].kind !== 'absent').sort(), `off after ${ran} ops`);
  }
});

test('stateFileChange: corrupt file is rewritten or removed; canonical file left alone', () => {
  const r = rec({ 'gtk.css': OURS.mark });
  const text = serializeRecord(r);
  assert.equal(stateFileChange(null, {}), null);
  assert.equal(stateFileChange(text, r), null);
  assert.deepEqual(stateFileChange(null, r), { text });
  assert.deepEqual(stateFileChange(text, {}), { text: null });
  assert.deepEqual(stateFileChange('{garbage', {}), { text: null });
  assert.deepEqual(stateFileChange('{garbage', r), { text });
  assert.deepEqual(stateFileChange(`{"gtk.css":"${OURS.mark}","bad":"rel"}`, r), { text });
});
