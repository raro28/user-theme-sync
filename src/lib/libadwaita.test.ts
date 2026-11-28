import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isManagedLink, planLinks, type ExistingEntry, type LinkEntry, type LinkPlanInput } from './libadwaita.js';

const CFG = '/h/.config/gtk-4.0';
const ROOTS = ['/h/.themes', '/h/.local/share/themes', '/usr/share/themes'];
const absent: ExistingEntry = { kind: 'absent' };
const link = (target: string): ExistingEntry => ({ kind: 'symlink', target });
const none: Record<LinkEntry, ExistingEntry> = { 'gtk.css': absent, 'gtk-dark.css': absent, assets: absent };

const input = (over: Partial<LinkPlanInput>): LinkPlanInput => ({
  enabled: true, configDir: CFG, themeRoots: ROOTS, source: null, existing: none, ...over,
});
const full = { dir: '/usr/share/themes/A/gtk-4.0', entries: ['gtk.css', 'gtk-dark.css', 'assets'] as LinkEntry[] };

test('isManagedLink: only <root>/<theme>/gtk-4.0/<entry>', () => {
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '/usr/share/themes/A/gtk-4.0/gtk.css', 'gtk.css', ROOTS), true);
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '../../.themes/B/gtk-4.0/gtk.css', 'gtk.css', ROOTS), true);
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '/usr/share/themes/A/gtk-4.0/gtk-dark.css', 'gtk.css', ROOTS), false);
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '/usr/share/themes/A/gtk.css', 'gtk.css', ROOTS), false);
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '/home/x/mine.css', 'gtk.css', ROOTS), false);
  assert.equal(isManagedLink(`${CFG}/gtk.css`, '/usr/share/themes-other/A/gtk-4.0/gtk.css', 'gtk.css', ROOTS), false);
});

test('fresh link of all entries the theme has', () => {
  assert.deepEqual(planLinks(input({ source: full })), {
    status: 'linked', conflicts: [],
    ops: [
      { op: 'link', path: `${CFG}/gtk.css`, target: '/usr/share/themes/A/gtk-4.0/gtk.css' },
      { op: 'link', path: `${CFG}/gtk-dark.css`, target: '/usr/share/themes/A/gtk-4.0/gtk-dark.css' },
      { op: 'link', path: `${CFG}/assets`, target: '/usr/share/themes/A/gtk-4.0/assets' },
    ],
  });
});

test('already linked: no ops', () => {
  const existing = { 'gtk.css': link(`${full.dir}/gtk.css`), 'gtk-dark.css': link(`${full.dir}/gtk-dark.css`), assets: link(`${full.dir}/assets`) };
  assert.deepEqual(planLinks(input({ source: full, existing })), { status: 'linked', conflicts: [], ops: [] });
});

test('switch theme: relink ours, drop entries the new theme lacks', () => {
  const existing = { 'gtk.css': link(`${full.dir}/gtk.css`), 'gtk-dark.css': link(`${full.dir}/gtk-dark.css`), assets: link(`${full.dir}/assets`) };
  const b = { dir: '/h/.themes/B/gtk-4.0', entries: ['gtk.css'] as LinkEntry[] };
  assert.deepEqual(planLinks(input({ source: b, existing })).ops, [
    { op: 'remove', path: `${CFG}/gtk.css` },
    { op: 'link', path: `${CFG}/gtk.css`, target: '/h/.themes/B/gtk-4.0/gtk.css' },
    { op: 'remove', path: `${CFG}/gtk-dark.css` },
    { op: 'remove', path: `${CFG}/assets` },
  ]);
});

test('disabled: remove ours only, leave foreign entries', () => {
  const existing = { 'gtk.css': link(`${full.dir}/gtk.css`), 'gtk-dark.css': { kind: 'other' } as ExistingEntry, assets: link('/elsewhere/assets') };
  assert.deepEqual(planLinks(input({ enabled: false, source: full, existing })), {
    status: 'disabled', conflicts: [], ops: [{ op: 'remove', path: `${CFG}/gtk.css` }],
  });
});

test('unsupported (theme without gtk-4.0): remove ours', () => {
  const existing = { ...none, assets: link(`${full.dir}/assets`) };
  assert.deepEqual(planLinks(input({ source: null, existing })), {
    status: 'unsupported', conflicts: [], ops: [{ op: 'remove', path: `${CFG}/assets` }],
  });
});

test('conflict: regular gtk.css blocks linking; our other links are removed', () => {
  const existing = { 'gtk.css': { kind: 'other' } as ExistingEntry, 'gtk-dark.css': link('/h/.themes/Old/gtk-4.0/gtk-dark.css'), assets: absent };
  assert.deepEqual(planLinks(input({ source: full, existing })), {
    status: 'conflict', conflicts: ['gtk.css'], ops: [{ op: 'remove', path: `${CFG}/gtk-dark.css` }],
  });
});

test('conflict: foreign symlink', () => {
  const existing = { ...none, assets: link('/home/x/my-assets') };
  const plan = planLinks(input({ source: full, existing }));
  assert.equal(plan.status, 'conflict');
  assert.deepEqual(plan.conflicts, ['assets']);
  assert.deepEqual(plan.ops, []);
});

test('foreign entry the theme does not provide is not a conflict', () => {
  const g = { dir: full.dir, entries: ['gtk.css'] as LinkEntry[] };
  const existing = { ...none, 'gtk-dark.css': { kind: 'other' } as ExistingEntry };
  assert.deepEqual(planLinks(input({ source: g, existing })), {
    status: 'linked', conflicts: [], ops: [{ op: 'link', path: `${CFG}/gtk.css`, target: `${full.dir}/gtk.css` }],
  });
});
