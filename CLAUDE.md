# Claude Code Instructions — user-theme-sync

## What this project is

A **GNOME Shell extension** (`user-theme-sync@ekthor`) that watches
`org.gnome.desktop.interface color-scheme` and applies a per-mode choice for each enabled
target. `prefer-dark` is dark mode; `default` and `prefer-light` are light mode
(`src/lib/scheme.ts`).

Target host: **Fedora 45, GNOME Shell 51.1** (`gtk4` 4.24.2, `libadwaita` 1.10.0, `gjs` 1.90.1,
`glib2` 2.90.1). `metadata.json` pins `shell-version` to `51`.

Status: the extension applies all targets below (verified in a headless gnome-shell 51.1, see
"Runtime verification"). The prefs page is a placeholder on `main`.

## Targets

`TargetId` (`src/lib/catalog.ts`) and key mapping (`src/lib/targets.ts`):

| `TargetId` | UI label | Written key | Settings keys (this extension) |
|---|---|---|---|
| `gtk` | Legacy apps | `org.gnome.desktop.interface gtk-theme` | `gtk-theme-enabled`, `gtk-theme-light`, `gtk-theme-dark` |
| `icons` | Icons | `org.gnome.desktop.interface icon-theme` | `icon-theme-enabled`, `icon-theme-light`, `icon-theme-dark` |
| `cursor` | Cursor | `org.gnome.desktop.interface cursor-theme` | `cursor-theme-enabled`, `cursor-theme-light`, `cursor-theme-dark` |
| `shell` | Shell | `org.gnome.shell.extensions.user-theme name` | `shell-theme-enabled`, `shell-theme-light`, `shell-theme-dark` |
| — | libadwaita override | symlinks in `$XDG_CONFIG_HOME/gtk-4.0/` (see "libadwaita override") | `libadwaita-enabled`; theme from `gtk-theme-<mode>` |
| — | Wallpaper | not written on a mode flip (see "Relationship to per-monitor-wallpaper and Mural") | — |

When writes happen (`src/runtime/themeSync.ts`, routing in `effectOfKeyChange`,
`src/lib/plan.ts`): on extension enable and on each `color-scheme` change, every enabled target
with a non-empty value for the active mode is written; a key already holding the value is not
rewritten. A change of `<t>-enabled` or `<t>-<active mode>` re-applies target `t` at once;
`<t>-<inactive mode>` writes nothing. `gtk-theme-<active mode>` and `libadwaita-enabled` re-sync
the libadwaita links. Nothing else is written, so a hand-set `gtk-theme` stays until the next
trigger. Extension disable writes nothing and leaves the links in place.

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
- `src/adapters/*` run under plain `gjs` (no shell needed); `src/extension.ts` and
  `src/runtime/*` run inside gnome-shell. Both are verifiable on this host without installing,
  in a headless gnome-shell on a private bus (see "Runtime verification"). Behavior in the
  operator's real session (install + one logout/login on Wayland) is a separate claim; say so
  when it is unverified.

## Architecture

Clean architecture: logic in `src/lib/`, thin adapters around it, entry points that only wire.
The GUI connects to the backend and holds no logic.

- `src/lib/` — pure logic. No `gi://` or `resource://` imports. Unit-tested
  (`*.test.ts`, `node --test`). `scheme.ts` (mode), `targets.ts` (key mapping), `plan.ts`
  (`planApply`, `effectOfKeyChange`), `catalog.ts` (theme classification, `buildCatalog`),
  `libadwaita.ts` (`planLinks`, ownership check), `paths.ts` (search paths, path normalization).
- `src/adapters/` — thin Gio/GLib wrappers around `src/lib/`, shared by the shell and prefs
  processes: Gio/GLib/GObject imports only. `fs.ts`, `env.ts` (GLib dirs), `catalog.ts`
  (`loadCatalog`), `settings.ts` (`readSnapshot`, `currentMode`, `applyWrites`, `lookupSchema`,
  `userThemesStatus`), `libadwaita.ts` (`inspectLibadwaita`, `syncLibadwaita`,
  `libadwaitaStatus`).
- `src/runtime/` — shell-process only. `themeSync.ts` (`ThemeSync`): signal wiring and logging.
- `src/extension.ts` — shell runtime entry (`Extension` from
  `resource:///org/gnome/shell/extensions/extension.js`). Wiring only: starts/stops `ThemeSync`.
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
no `gi://*` or `resource://*`; `src/adapters/**` imports only `gi://Gio`, `gi://GLib`,
`gi://GObject` and no `resource://*`; `gi://Gtk`, `gi://Gdk`, `gi://Adw` are allowed only in
`src/ui/**`, `src/prefs.ts`, `src/dev/**`.

`tsconfig.json` includes `@girs/gjs/dom` for the GJS `console` and `TextDecoder` globals.

## Theme catalog

`loadCatalog()` (`src/adapters/catalog.ts`) scans the search paths synchronously and returns
`Catalog.list(target): ThemeInfo[]` (`{ id, name, libadwaita? }`; `id` is the directory name and
the value written). Search paths, highest priority first (`src/lib/paths.ts`): themes
`~/.themes`, `$XDG_DATA_HOME/themes`, `$XDG_DATA_DIRS/themes` (the order of User Themes'
`getThemeDirs()` in `util.js` on this host); icons `~/.icons`, `$XDG_DATA_HOME/icons`,
`$XDG_DATA_DIRS/icons`. Per target, the first qualifying dir of an id wins.

| Target | A dir qualifies when it has | Extra entries |
|---|---|---|
| `gtk` | `gtk-3.0/gtk.css` (`libadwaita: true` when some root has `<id>/gtk-4.0/gtk.css`) | built-ins `Adwaita`, `HighContrast` |
| `shell` | `gnome-shell/gnome-shell.css` | `{ id: '', name: 'Default' }`, listed first |
| `icons` | `index.theme` with a non-empty `[Icon Theme] Directories`/`ScaledDirectories` | — |
| `cursor` | `cursors/` | — |

`gtk-3.0/gtk.css` (rather than `gtk-3.0/`) excludes `/usr/share/themes/{Default,Emacs}`, which
`gtk3` ships with only `gtk-3.0/gtk-keys.css`. The icon rule excludes `/usr/share/icons/default`
(`Inherits=` only) and cursor-only themes. `Hidden=true` is ignored: `/usr/share/icons/Adwaita`
sets it. `name` is the unlocalized `Name` from `index.theme` (`[Icon Theme]`, else
`[Desktop Entry]`, else `[X-GNOME-Metatheme]`), else the id. Lists are sorted by name
(case-insensitive), then id.

## libadwaita override

Opt-in (`libadwaita-enabled`, default `false`). Theme: `gtk-theme-<active mode>`, independent of
`gtk-theme-enabled`. The source is the first theme root holding `<theme>/gtk-4.0/gtk.css`; each of
`gtk.css`, `gtk-dark.css`, `assets` that exists there is symlinked (absolute target) from
`$XDG_CONFIG_HOME/gtk-4.0/`.

Ownership (`isManagedLink`, `src/lib/libadwaita.ts`): an entry is ours only if it is a symlink
resolving to `<theme root>/<any theme>/gtk-4.0/<same entry name>`. Only ours are replaced or
removed. `planLinks` status:

- `disabled` — `libadwaita-enabled` false: our links are removed.
- `unsupported` — enabled, theme empty or without `gtk-4.0/gtk.css`: our links are removed.
- `conflict` — a regular file, directory or foreign symlink occupies an entry the theme provides:
  nothing is linked, our other links are removed, the occupant is untouched, the shell logs a
  warning. Prefs reads the same status via `libadwaitaStatus(settings)` or
  `inspectLibadwaita(theme, enabled)` (no side effects).
- `linked` — links match the theme.

Live reload, verified on this host (GTK 4.24.2, libadwaita 1.10.0) in the headless session with a
gjs `Adw.Application` reporting `Gtk.Label.get_color()`:

- A running libadwaita app does **not** reload `~/.config/gtk-4.0/gtk.css`. Its color stayed at
  the value loaded at startup through: relinking `gtk.css` to another theme, rewriting the linked
  file's contents in place, replacing the link by hand, setting `gtk-theme`, and
  `color-scheme` flips (which the app did see: `AdwStyleManager.dark` toggled).
- An app started after the change loads the current `gtk.css`. Running apps need a restart.
- `~/.config/gtk-4.0/gtk-dark.css` is not loaded: in dark mode, with only `gtk-dark.css`
  present, the label color equalled the no-user-CSS baseline; with both present, `gtk.css` won.
  The dark variant comes from picking a dark theme as `gtk-theme-dark`.
- `Gtk.Settings.gtk_theme_name` reads `Adwaita-empty` in the libadwaita app, so the `gtk` target
  (`gtk-theme`) does not style libadwaita apps.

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
`''`). Plus `libadwaita-enabled` (`b`, default `false`). Key names are in the Targets table.
Renaming or retyping a key breaks existing users' settings; treat it as a breaking change.

## Dependency on User Themes

The shell theme target writes `org.gnome.shell.extensions.user-theme name`. That key belongs to
GNOME's **User Themes** extension (`user-theme@gnome-shell-extensions.gcampax.github.com`;
Fedora RPM `gnome-shell-extension-user-theme`, schema in `/usr/share/glib-2.0/schemas`), which
loads the theme from `~/.themes`, `$XDG_DATA_HOME/themes`, `$XDG_DATA_DIRS/themes`
(`<name>/gnome-shell/gnome-shell.css`). It must be enabled for the shell theme to change. This
extension ships no stylesheet of its own.

The schema is looked up in the default schema source, then in
`gnome-shell/extensions/<uuid>/schemas` under `$XDG_DATA_HOME` and each `$XDG_DATA_DIRS` entry
(`lookupSchema`, `src/adapters/settings.ts`). When it is absent the shell write is skipped and
logged. `userThemesStatus()` returns `{ installed, enabled }`: `installed` = schema found;
`enabled` = UUID in `org.gnome.shell enabled-extensions` and not in `disabled-extensions`. The
prefs warning that uses it is not on `main` yet.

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

## Runtime verification

Method used on this host (scripts are scratch, not in the repo): `env -i` with `HOME`,
`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` set to
throwaway dirs, then `dbus-run-session -- gnome-shell --headless --wayland --no-x11
--virtual-monitor 640x480`. The private bus activates its own `dconf-service`, which writes
`$XDG_CONFIG_HOME/dconf/user` under the throwaway HOME; the operator's dconf and
`~/.config/gtk-4.0` are not touched (checked after the run). `dist/` is copied to
`$XDG_DATA_HOME/gnome-shell/extensions/user-theme-sync@ekthor` and enabled through
`org.gnome.shell enabled-extensions` before the shell starts; `gsettings --schemadir` drives this
extension's keys and `gnome-extensions enable/disable` the extension. GTK test apps run in that
session with `GDK_BACKEND=wayland WAYLAND_DISPLAY=wayland-0`; no window opens on the operator's
display. `org.gnome.Shell.Eval` is not used.

Verified with fake themes (75 checks, 0 failed): target keys and links on enable, on
`prefer-dark`/`prefer-light`/`default`, on active-mode and inactive-mode edits, with an empty
value, with a target disabled, with a hand-set `gtk-theme`, for a theme without `gtk-4.0`, for a
regular-file and a foreign-symlink `gtk.css` conflict and its clearing, for
`libadwaita-enabled` off/on beside a foreign `gtk-dark.css`, and across extension
disable/enable. User Themes logged `loading user theme: <fake theme>/gnome-shell/gnome-shell.css`
on each shell-target write. Schema-absent path (plain `gjs`, `GSETTINGS_BACKEND=memory`,
`GSETTINGS_SCHEMA_DIR` without the user-theme schema): `userThemesStatus()` =
`{installed:false}` and the shell write returns `no-schema`; with the schema compiled only in
`$XDG_DATA_HOME/gnome-shell/extensions/<uuid>/schemas` it is found and written.

## Roadmap (not built)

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
