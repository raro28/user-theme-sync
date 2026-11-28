# Claude Code Instructions — user-theme-sync

## What this project is

A **GNOME Shell extension** (`user-theme-sync@ekthor`) that watches
`org.gnome.desktop.interface color-scheme` and applies a per-mode choice for each enabled
target. `prefer-dark` is dark mode; `default` and `prefer-light` are light mode
(`src/lib/scheme.ts`).

Target host: **Fedora 45, GNOME Shell 51.1** (`gtk4` 4.24.2, `libadwaita` 1.10.0, `gjs` 1.90.1,
`glib2` 2.90.1). `metadata.json` pins `shell-version` to `51`.

Status: scaffold. The extension and prefs are compiling stubs; no target is applied yet.

## Targets

| Target | Written key | Settings keys (this extension) |
|---|---|---|
| GTK3 theme | `org.gnome.desktop.interface gtk-theme` | `gtk-theme-enabled`, `gtk-theme-light`, `gtk-theme-dark` |
| Icon theme | `org.gnome.desktop.interface icon-theme` | `icon-theme-enabled`, `icon-theme-light`, `icon-theme-dark` |
| Cursor theme | `org.gnome.desktop.interface cursor-theme` | `cursor-theme-enabled`, `cursor-theme-light`, `cursor-theme-dark` |
| Shell theme | `org.gnome.shell.extensions.user-theme name` | `shell-theme-enabled`, `shell-theme-light`, `shell-theme-dark` |
| Wallpaper | not written on a mode flip (see "Relationship to per-monitor-wallpaper and Mural") | — |

## Chat format

These rules bind your replies and any document you write or edit, equally.

- Only hard verified facts. Analytically verify any claim before stating it.
- No assumptions, no hypotheticals. If one is unavoidable, mark it visibly as such.
- Verify against the code and a real run on this host — not prior knowledge or stale docs.
- No silent scope: report what you ran, what passed, and what you skipped.
- Not chatty. State facts directly — no narrative framing, preamble, or filler.
- Avoid antithesis prose ("not X, but Y"; "it isn't this, it's that"). State the fact once.

## Verify, don't assert — applied to this repo

"Verified" means reproduced on this host, not "the build passed". A green `tsc`/`eslint`/build
proves the bundle compiles; it proves **nothing** about runtime behavior.

- `src/lib/*` is **pure and node-testable** — the only code `npm test` covers.
- `src/ui/*` (prefs widgets) is verifiable on this host without installing, via the
  standalone prefs host (see "Live-mock workflow").
- `src/extension.ts` and its adapters run inside gnome-shell and need a **live GNOME 51
  session** (install + one logout/login on Wayland). Say so when a change there is unverified.

## Architecture

Clean architecture: logic in `src/lib/`, thin adapters around it, entry points that only wire.
The GUI connects to the backend and holds no logic.

- `src/lib/` — pure logic. No `gi://` or `resource://` imports. Unit-tested
  (`*.test.ts`, `node --test`).
- Adapters — thin GSettings/Gio wrappers that read/write the keys in the Targets table and
  feed `src/lib/`. None exist yet.
- `src/extension.ts` — shell runtime entry (`Extension` from
  `resource:///org/gnome/shell/extensions/extension.js`). Wiring only.
- `src/prefs.ts` — prefs-process entry (`ExtensionPreferences` from
  `resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js`). Wiring only: adds the page
  from `src/ui/page.ts`.
- `src/ui/` — GTK4/libadwaita widgets. Must not import `resource://` modules, so the
  standalone host can load them.
- `src/dev/prefsHost.ts` — standalone gjs host for `src/ui/` (development only; not shipped).

esbuild bundles `src/extension.ts` and `src/prefs.ts` separately (ESM) with `gi://*` and
`resource://*` externalized. Types come from `@girs/*` (`tsconfig.json` `types`).

`tsconfig.json` sets `useDefineForClassFields: false` and it must stay: typed class fields on
`GObject.registerClass` subclasses otherwise compile to field definitions that shadow GObject
properties under gjs.

ESLint (`no-restricted-imports`, `eslint.config.js`) enforces the layering: `src/lib/**` imports
no `gi://*` or `resource://*`; `gi://Gtk`, `gi://Gdk`, `gi://Adw` are allowed only in `src/ui/**`,
`src/prefs.ts`, `src/dev/**`.

## Build & verify loop

```bash
npm run check    # tsc --noEmit (tsconfig.json: src without tests, GJS types; tsconfig.test.json: src/lib incl. *.test.ts, node types)
npm run lint     # eslint src
npm test         # esbuild src/lib/*.test.ts -> node --test
npm run build    # rm -rf dist, then dist/{extension.js,prefs.js,metadata.json}, dist/schemas/ (xml + gschemas.compiled)
```

`npm run build` needs `glib-compile-schemas` (`glib2` on Fedora, `libglib2.0-bin` on Ubuntu).

CI (`.github/workflows/ci.yml`) runs check → lint → test → build on every PR and on push to
`main`. `.github/workflows/release.yml` runs the same on `v*` tags, then
`scripts/package.sh VERSION` produces `user-theme-sync-VERSION.tar.gz` (directory
`user-theme-sync@ekthor/`) and `user-theme-sync-VERSION.zip` (files at the root), both
attached to the GitHub release. Keep all four green before claiming done.

## Live-mock workflow

```bash
npm run prefs:host                 # build dist/ + .dev-build/prefs-host.js, then run it
npm run prefs:build                # build only
gjs -m .dev-build/prefs-host.js    # run an existing host build
```

The host is an `Adw.Application` (`NON_UNIQUE`) that opens an `Adw.PreferencesWindow` and adds
`buildPage(settings)` from `src/ui/page.ts`. `settings` is a `Gio.Settings` for
`org.gnome.shell.extensions.user-theme-sync`, loaded from `dist/schemas` (resolved relative to
the host file) over `Gio.memory_settings_backend_new()`: values start at schema defaults and
nothing is written to dconf. The extension need not be installed. A window opens on the
user's display.

## Settings contract

Schema `org.gnome.shell.extensions.user-theme-sync`, path
`/org/gnome/shell/extensions/user-theme-sync/`, source
`schemas/org.gnome.shell.extensions.user-theme-sync.gschema.xml`. Per target:
`<target>-enabled` (`b`, default `false`), `<target>-light` and `<target>-dark` (`s`, default
`''`). Key names are in the Targets table. Renaming or retyping a key breaks existing users'
settings; treat it as a breaking change.

## Dependency on User Themes

The shell theme target writes `org.gnome.shell.extensions.user-theme name`. That key belongs to
GNOME's **User Themes** extension (`user-theme@gnome-shell-extensions.gcampax.github.com`;
Fedora RPM `gnome-shell-extension-user-theme`, schema in `/usr/share/glib-2.0/schemas`), which
loads the theme. It must be enabled for the shell theme to change; the prefs will warn when it
is not (not implemented yet). This extension ships no stylesheet of its own.

## Relationship to per-monitor-wallpaper and Mural

- **Wallpaper** is not written by this extension. `../per-monitor-wallpaper` follows
  `color-scheme` itself, reading `~/.config/per-monitor-wallpaper/config.json` in the shape
  `{"light":{"default","monitors"},"dark":{"default","monitors"}}`. The legacy flat shape
  (`{"default","monitors"}`) is read as both modes; writers write only the new shape; a missing
  mode or monitor falls back to the other mode. WIP: this shape is not on
  per-monitor-wallpaper's `main` yet.
- **Mural** (`../mural`, GTK4/libadwaita app) — planned: this extension's prefs embed Mural's
  wallpaper-picking widgets, consumed as a GitHub npm dependency and bundled by esbuild into
  `dist/prefs.js`. Not started.

## Install & runtime

`./install.sh` runs `npm ci && npm run build`, symlinks `dist/` to
`~/.local/share/gnome-shell/extensions/user-theme-sync@ekthor`, and attempts
`gnome-extensions enable` (`--copy` to copy, `--uninstall` to disable and remove). On GNOME 51
that command exits 2 for a UUID the running shell has not loaded, so a first install is not
enabled by the script: log out and back in once, then run
`gnome-extensions enable user-theme-sync@ekthor`.

Nested testing: `gnome-shell --devkit` is listed in `gnome-shell --help` on this host and
`mutter-devkit` 51.1 is installed (`rpm -q mutter-devkit`; `/usr/libexec/mutter-devkit`).
Unverified: no devkit session has been run for this repo.

## Roadmap (not built)

- GTK4/libadwaita CSS override per mode.
- Per-mode accent color.
- Shared config package between Mural and per-monitor-wallpaper.
- RPM spec, in `~/Projects/rpm-specs` (deferred).

Inspiration only: https://github.com/tuberry/user-theme-x.

## Document hygiene

Docs (this file, README, design notes) hold **current truth or explicitly-marked WIP only** —
never "we said X, now Y" deliberation history. When something changes, rewrite in place.

When present, specs and plans under `docs/superpowers/` are committed in this repo. Keep them
current with reality.

## Working conventions

- **Operator decides scope.** No "while I'm here" additions — any feature, dependency, or
  refactor beyond the task goes in only when asked. Suggest with rationale + cost; never assume.
- **No embedded scripts:** do not embed one language inside another via heredocs or inline
  strings. Extract logic to a named file and invoke it. Single-line invocations are fine.
- **Propagate fixes:** when fixing a defect, grep the tree for the same pattern. Local
  correctness is not global correctness.
- **Style:** terse and factual in code, comments, and commits. Match the surrounding file's
  brevity and idiom. Keep edits minimal.

## Environment

An **`rtk` hook** rewrites shell commands. When you need raw, unfiltered output (a valid
applyable diff, exact `ls`/`find` results), run it via `rtk proxy <cmd>`.

## Git

- Commit or push only when explicitly asked.
- Default branch `main`. Work on `feat/*` or `fix/*` branches; open a PR to `main`. A PR merges
  after CI is green and it has been reviewed.
- Conventional Commits with a scope: `feat(lib):`, `fix(prefs):`, `build:`, `ci:`, `docs:`,
  `release(vX.Y.Z):`.
- Releases ship by pushing a `v*` tag (triggers the release workflow).
- Post-merge cleanup only for branches you created or were asked to merge: prove merged-ness
  (branch tip is an ancestor of `main`), then delete with `git branch -d` (safe), never `-D`.
