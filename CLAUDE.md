# Claude Code Instructions — user-theme-sync

## What this project is

A **GNOME Shell extension** (`user-theme-sync@ekthor`) that watches
`org.gnome.desktop.interface color-scheme` and applies a per-mode choice for each enabled
target. `prefer-dark` is dark mode; `default` and `prefer-light` are light mode
(`src/lib/scheme.ts`).

Target host: **Fedora 45, GNOME Shell 51.2** (`gtk4` 4.24.2, `libadwaita` 1.10.0, `gjs` 1.90.2,
`glib2` 2.90.2). `metadata.json` pins `shell-version` to `51`.

Status: the extension applies all targets in [docs/targets.md](docs/targets.md) (verified in a
headless gnome-shell 51.1, see [docs/runtime-verification.md](docs/runtime-verification.md)). The
Style page lists the scanned themes, edits the settings keys and shows live User Themes and
libadwaita status (verified headless, see
[docs/runtime-verification.md](docs/runtime-verification.md)).

The Wallpaper page embeds [Mural](https://github.com/raro28/mural)'s editor, which writes the config that
[per-monitor-wallpaper](https://github.com/raro28/per-monitor-wallpaper) reads; this extension applies no wallpaper
itself. Details: [docs/related-projects.md](docs/related-projects.md).

Load-bearing: the GSettings schema and its key names, in
[docs/settings-contract.md](docs/settings-contract.md).

Code layout, layering and entry points: [docs/architecture.md](docs/architecture.md).

`metadata.json` `session-modes` must stay `["user", "unlock-dialog"]`:
[docs/session-modes.md](docs/session-modes.md).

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
  standalone prefs host (see [docs/prefs-dev-host.md](docs/prefs-dev-host.md)) and
  `npm run check:gjs`.
- `src/adapters/*` run under plain `gjs` (no shell needed); `src/extension.ts` and
  `src/runtime/*` run inside gnome-shell. Both are verifiable on this host without installing,
  in a headless gnome-shell on a private bus (see
  [docs/runtime-verification.md](docs/runtime-verification.md)). Behavior in the
  operator's real session (install + one logout/login on Wayland) is a separate claim; say so
  when it is unverified.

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

```bash
npm run check:gjs  # build, bundle src/dev/{pageCheck,lifecycleCheck}.ts, run each via scripts/gjs-check.sh
```

Local only (CI's Ubuntu image has no gjs with libadwaita ≥ 1.7 for `Adw.ToggleGroup`); needs `gjs`,
`gtk4` (`gtk4-broadwayd`) and `libadwaita`. `scripts/gjs-check.sh` runs a script on a private
`gtk4-broadwayd` display (temp `XDG_RUNTIME_DIR`, `HOME` and `XDG_CONFIG_HOME`, web front end on a
unix socket in it, `GSETTINGS_BACKEND=memory`), so no window or connection reaches the user's
display and nothing reaches dconf or the user's config. Each script exits 1 on a failed check.
Run both after any change in `src/ui/` or `src/prefs.ts`. What each script covers:
[docs/prefs-dev-host.md](docs/prefs-dev-host.md) (GJS check scripts).

## Install & runtime

`./install.sh` runs `npm ci && npm run build`, symlinks `dist/` to
`~/.local/share/gnome-shell/extensions/user-theme-sync@ekthor`, and attempts
`gnome-extensions enable` (`--copy` to copy, `--uninstall` to disable and remove). On GNOME 51
that command exits 2 for a UUID the running shell has not loaded, so a first install is not
enabled by the script: log out and back in once, then run
`gnome-extensions enable user-theme-sync@ekthor`.

## Document hygiene

Docs (this file, README, the `docs/` reference files, design notes) hold **current truth or
explicitly-marked WIP only** — never "we said X, now Y" deliberation history. When something
changes, rewrite in place.

Specs and plans under `docs/superpowers/` are committed as historical records. Once executed,
later plans, executions and audits leave them untouched unless they are relevant to the work at
hand. Current truth lives in this file, README and the `docs/` reference files.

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
- Default branch `main`; work on `feat/*`, `fix/*`, `docs/*` or `release/*` branches.
- Conventional Commits, scoped where one applies: `feat(lib):`, `fix(prefs):`,
  `refactor(runtime):`, `test(dev):`, `build:`, `ci:`, `docs:`, `release(vX.Y.Z):`.
- `main` is protected: merges need the `build` check green (no bypass) and one non-self
  approval (admins may bypass the review only). Push changes through a PR, including
  `release(vX.Y.Z)` version bumps.
- Tag `v*` on `main` after merge to ship a release (release workflow; the tag must equal the
  `package.json` version).
- Post-merge cleanup only for branches you created or were asked to merge: prove merged-ness
  (branch tip is an ancestor of `main`), then delete with `git branch -d` (safe), never `-D`.

## Reference docs

Detail that a session needs only for a specific task (not auto-loaded — read on demand):

- [docs/targets.md](docs/targets.md) — targets, setting keys per target, when writes happen, shell-write deferral.
- [docs/architecture.md](docs/architecture.md) — layering, entry points, prefs page structure,
  ESLint import rules, the `useDefineForClassFields` rule.
- [docs/theme-catalog.md](docs/theme-catalog.md) — theme scanning rules and how prefs rows list themes.
- [docs/libadwaita-override.md](docs/libadwaita-override.md) — override files, ownership record, sync plan, status, how GTK loads it.
- [docs/night-light-follow.md](docs/night-light-follow.md) — Night Light follow behavior and measured `NightLightActive` facts.
- [docs/settings-contract.md](docs/settings-contract.md) — GSettings schema and key names (load-bearing).
- [docs/user-themes-dependency.md](docs/user-themes-dependency.md) — User Themes extension dependency, status and prefs banner.
- [docs/related-projects.md](docs/related-projects.md) — wallpaper handling split with
  [per-monitor-wallpaper](https://github.com/raro28/per-monitor-wallpaper) and
  [Mural](https://github.com/raro28/mural).
- [docs/session-modes.md](docs/session-modes.md) — `session-modes` justification, lock re-apply behavior, nested testing.
- [docs/prefs-dev-host.md](docs/prefs-dev-host.md) — running the standalone prefs host with
  fakes, the `ModeView` binding rule, what the GJS checks cover. Read before editing `src/ui/*`.
- [docs/prefs-status.md](docs/prefs-status.md) — `LiveStatus`: what it queries and when it
  refreshes; no synchronous D-Bus on the prefs UI thread.
- [docs/prefs-window-lifetime.md](docs/prefs-window-lifetime.md) — rules that keep the prefs
  window collectable. Read before editing `src/ui/*` or `src/prefs.ts`.
- [docs/runtime-verification.md](docs/runtime-verification.md) — headless gnome-shell method and the runs performed.
- [docs/roadmap.md](docs/roadmap.md) — ideas not built.
