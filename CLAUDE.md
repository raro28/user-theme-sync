# Claude Code Instructions — user-theme-sync

## What this project is

A **GNOME Shell extension** (`user-theme-sync@ekthor`) that watches
`org.gnome.desktop.interface color-scheme` and applies a per-mode choice for each enabled
target. `prefer-dark` is dark mode; `default` and `prefer-light` are light mode
(`src/lib/scheme.ts`).

Target host: **Fedora 45, GNOME Shell 51.1** (`gtk4` 4.24.2, `libadwaita` 1.10.0, `gjs` 1.90.1,
`glib2` 2.90.1). `metadata.json` pins `shell-version` to `51`.

Status: the extension applies all targets below (verified in a headless gnome-shell 51.1, see
"Runtime verification"). The Style page lists the scanned themes, edits the settings keys and
shows live User Themes and libadwaita status (verified headless, see "Runtime verification").

## Targets

`TargetId` (`src/lib/catalog.ts`) and key mapping (`src/lib/targets.ts`):

| `TargetId` | UI label | Written key | Settings keys (this extension) |
|---|---|---|---|
| `gtk` | Legacy apps | `org.gnome.desktop.interface gtk-theme` | `gtk-theme-enabled`, `gtk-theme-light`, `gtk-theme-dark` |
| `icons` | Icons | `org.gnome.desktop.interface icon-theme` | `icon-theme-enabled`, `icon-theme-light`, `icon-theme-dark` |
| `cursor` | Cursor | `org.gnome.desktop.interface cursor-theme` | `cursor-theme-enabled`, `cursor-theme-light`, `cursor-theme-dark` |
| `shell` | Shell | `org.gnome.shell.extensions.user-theme name` | `shell-theme-enabled`, `shell-theme-light`, `shell-theme-dark` |
| — | libadwaita override | `$XDG_CONFIG_HOME/gtk-4.0/gtk.css` and per-mode files in `$XDG_STATE_HOME/user-theme-sync/` (see "libadwaita override") | `libadwaita-enabled`; themes from `gtk-theme-light`, `gtk-theme-dark` |
| — | Wallpaper | not written on a mode flip (see "Relationship to per-monitor-wallpaper and Mural") | — |
| — | Dark Style Follows Night Light | `org.gnome.desktop.interface color-scheme` (the input of every row above; see "Night Light follow") | `follow-night-light` |

When writes happen (`src/runtime/themeSync.ts`, routing in `effectOfKeyChange`,
`src/lib/plan.ts`): on extension enable and on each `color-scheme` change, every enabled target's
value for the active mode is written; a key already holding the value is not rewritten. An empty
value is skipped for `gtk`, `icons`, `cursor` (unset) and written for `shell`, where `''` is the
`Default` choice (`TargetSpec.emptyIsValue`; User Themes' `_changeTheme()` sets
`Main.setThemeStylesheet(null)` for an empty name). A change of `<t>-enabled` or `<t>-<active mode>` re-applies target `t` at once;
`<t>-<inactive mode>` writes nothing. `gtk-theme-light`, `gtk-theme-dark` and `libadwaita-enabled`
re-sync the libadwaita override (both modes); a `color-scheme` change does not. Nothing else is
written, so a hand-set `gtk-theme` stays until the next trigger. Extension disable writes nothing
and leaves the override files in place.

The shell target is written only while the screen is unlocked and User Themes' extension state is
`ACTIVE` (`Main.extensionManager.lookup(uuid).state`); otherwise it is deferred (`splitDeferred`,
`src/lib/plan.ts`; `ThemeSync` watches `Main.sessionMode` `updated` and `Main.extensionManager`
`extension-state-changed`, both disconnected in `stop()`). The deferred write then applies the
active mode's value at that time. User Themes absent, not enabled, disabled at runtime, or in an
error state means no `name` write (not enabled and disabled: verified headless, see "Runtime
verification"; absent and error state: from the code). Reason: its `disable()` (on lock, since it
has `session-modes` `["user"]`, or when the user disables it) leaves its `changed::name` handler
connected with `_settings` null, so a `name` write while it is not `ACTIVE` logs `JS ERROR:
TypeError: can't access property "get_string", this._settings is null`. The other targets and the
libadwaita override are applied meanwhile.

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
  standalone prefs host (see "Live-mock workflow") and `npm run check:gjs`.
- `src/adapters/*` run under plain `gjs` (no shell needed); `src/extension.ts` and
  `src/runtime/*` run inside gnome-shell. Both are verifiable on this host without installing,
  in a headless gnome-shell on a private bus (see "Runtime verification"). Behavior in the
  operator's real session (install + one logout/login on Wayland) is a separate claim; say so
  when it is unverified.

## Architecture

Clean architecture: logic in `src/lib/`, thin adapters around it, entry points that only wire.
The GUI connects to the backend and holds no logic.

- `src/lib/` — pure logic. No `gi://` or `resource://` imports. Unit-tested
  (`*.test.ts`, `node --test`). `scheme.ts` (mode, `MODES`), `targets.ts` (key mapping), `plan.ts`
  (`planApply`, `effectOfKeyChange`, `splitDeferred`), `catalog.ts` (theme classification, `buildCatalog`),
  `libadwaita.ts` (`gtkCssText`, `modeCssText`, `planOverride` over the record, record
  parse/serialize, `intentRecord`, `opStillValid`, `settledRecord`, `stateFileChange`), `paths.ts` (search
  paths, path normalization), `choices.ts` (`themeChoices`, the items of a per-mode theme row),
  `extensions.ts` (`extensionRunState`, `ExtensionStatus` (= `UserThemesStatus`),
  `extensionProblem`, `userThemesBannerKind`, `enableExtensionLists`), `nightLight.ts` (the keys and
  schema names `FOLLOW_NIGHT_LIGHT_KEY`, `NIGHT_LIGHT_SCHEMA`, `NIGHT_LIGHT_ENABLED_KEY`,
  `SCHEDULE_AUTOMATIC_KEY`, `SCHEDULE_FROM_KEY`, `SCHEDULE_TO_KEY`; `schemeForNightLight`;
  `NightLightKeys`, `formatHour`, `nightLightSummary`; see "Night Light follow").
- `src/adapters/` — thin Gio/GLib wrappers around `src/lib/`, shared by the shell and prefs
  processes: Gio/GioUnix/GLib/GObject imports only. `fs.ts`, `env.ts` (GLib dirs), `catalog.ts`
  (`loadCatalog`), `settings.ts` (`readSnapshot`, `currentMode`, `applyWrites`, `lookupSchema`,
  `userThemesStatus` and `perMonitorWallpaperStatus` (installed, enabled), `enableUserThemes`),
  `libadwaita.ts` (`themeGtk4Css`, `modeThemes`, `inspectLibadwaita`, `syncLibadwaita`,
  `libadwaitaStatus`), `signals.ts` (`SignalConnections`: handler ids, one `disconnectAll()`),
  `mural.ts` (`muralApp`; `launchMural(context)`: launches the Mural app via
  `GioUnix.DesktopAppInfo` with the caller's `Gio.AppLaunchContext`, throws when it is not
  installed or the launch fails), `controlCenter.ts` (`controlCenterApp`; `launchNightLightSettings(context)`:
  runs `gnome-control-center display`, the panel that holds Night Light), `nightLight.ts`
  (`nightLightSettings`, `readNightLightKeys`, `enableNightLight`, `NightLightWatch`: gsd-color's
  `NightLightActive` through a proxy).
  Prefs-process only: `status.ts` (`LiveStatus`, `StatusSnapshot`, see "Prefs status").
- `src/runtime/` — shell-process only. `themeSync.ts` (`ThemeSync`): signal wiring, the deferred shell
  write while locked, and logging. `nightLightFollow.ts` (`NightLightFollow`): the color-scheme writes
  of "Night Light follow" and its proxy.
- `src/extension.ts` — shell runtime entry (`Extension` from
  `resource:///org/gnome/shell/extensions/extension.js`). Wiring only: starts/stops `ThemeSync` and
  `NightLightFollow`.
- `src/prefs.ts` — prefs-process entry (`ExtensionPreferences` from
  `resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js`). Wiring only: calls `addPages`
  (`src/ui/page.ts`) with `loadCatalog()`, a `LiveStatus` as `PrefsStatus` (with
  `enableUserThemes`, `launchMural`) and a release that destroys the `LiveStatus` (see "Prefs
  window lifetime").
- `src/ui/` — GTK4/libadwaita widgets. Must not import `resource://` modules, so the
  standalone host can load them. Entry: `addPages(window, settings, catalog, status, nightLight,
  release)` (`src/ui/page.ts`) adds two `Adw.PreferencesPage`s to the `Adw.PreferencesWindow`, which
  shows them in a header-bar view switcher, and sets its default size to 680x860 (each page fits
  without scrolling at 1920x1080, except the Style page with both the User Themes banner and the
  libadwaita conflict row shown, which scrolls about 40 px; see "Runtime verification"):
  - Style (`style`): the User Themes banner, `nightLightGroup`, `modeSwitcherGroup`, the per-mode
    Themes groups, `libadwaitaGroup`;
  - Wallpaper (`wallpaper`): its own `modeSwitcherGroup` on the same `ModeView`, `wallpaperGroup`.
  The window keeps its own content (the prefs dialog requires `visible_page`) and toast overlay.
  Handlers go into the window's own `SignalConnections` with
  `settings.create_action('libadwaita-enabled')`; on the window's `close-request`, and when
  building throws, it disconnects them and calls `release`.
  `PrefsStatus` (snapshot, subscribe, `enableUserThemes`, `openMural(context)`, `openNightLightSettings(context)`) is in
  `src/ui/types.ts`; data types come from `src/lib/` and `src/adapters/`. Handlers on `settings`
  and `libadwaitaEnabled` are added to `signals`. Binding and presentation only.
  `nightLightGroup` (`src/ui/nightLight.ts`), the first group of the Style page: an `Adw.SwitchRow` "Dark Style
  Follows Night Light" bound to `settings.create_action('follow-night-light')` (`bindBoolAction`).
  `nightLight` is gsd-color's `Gio.Settings` (null when its schema is not installed; the row is then
  insensitive with the subtitle "Night Light settings are not installed"); its handler goes into
  `signals`. The subtitle is `nightLightSummary(readNightLightKeys(nightLight))`: "Night Light is off"
  while `night-light-enabled` is false, else "Sunset to sunrise" for the automatic schedule, else
  "HH:MM – HH:MM" from `night-light-schedule-from`/`-to` (24 h; the dark style starts up to 1 h before
  the "from" time, see "Night Light follow"). A flat suffix button (icon
  `adw-external-link-symbolic`, tooltip "Night Light Settings") calls
  `PrefsStatus.openNightLightSettings(context)` with its display's `Gdk.AppLaunchContext`; a thrown error
  shows as a toast (`launchOrToast`, `src/ui/toast.ts`, shared with the Open Mural row); it shows while
  `StatusSnapshot.controlCenterInstalled`. The page writes none of gsd-color's keys.
- `src/dev/` — standalone gjs host for `src/ui/` with a fake catalog and fake status, and
  `pageCheck.ts`, `lifecycleCheck.ts` (`npm run check:gjs`, see "Build & verify loop")
  (development only; not shipped).

esbuild bundles `src/extension.ts` and `src/prefs.ts` separately (ESM) with `gi://*` and
`resource://*` externalized. Types come from `@girs/*` (`tsconfig.json` `types`).

`tsconfig.json` sets `useDefineForClassFields: false` and it must stay: typed class fields on
`GObject.registerClass` subclasses otherwise compile to field definitions that shadow GObject
properties under gjs.

ESLint (`eslint.config.js`) enforces the layering with `no-restricted-imports`: `src/lib/**`
imports no `gi://*` or `resource://*`; `src/adapters/**` imports only `gi://Gio`, `gi://GioUnix`, `gi://GLib`,
`gi://GObject` (with or without `?version=`) and no `resource://*`; `gi://Gtk`, `gi://Gdk`,
`gi://Adw` are allowed only in `src/ui/**`, `src/prefs.ts`, `src/dev/**`; `src/ui/**` imports no
`resource://*`; every file outside `src/ui/**`, `src/prefs.ts`, `src/dev/**` imports nothing from
`src/ui/` and nothing from `src/adapters/status.ts` (prefs-only: D-Bus, file monitors);
`mural` (and `mural/*`) is imported only in `src/ui/**` and `src/dev/**`.
`no-restricted-syntax` rejects a dynamic `import('gi://Gtk|Gdk|Adw…')` outside
`src/ui/**`, `src/prefs.ts`, `src/dev/**`. Flat config replaces a rule's options per file instead
of merging them, so each block lists every restriction for its files.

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
| `icons` | `index.theme` with a non-empty `[Icon Theme] Directories`/`ScaledDirectories` | `hicolor` excluded |
| `cursor` | `cursors/` | — |

`gtk-3.0/gtk.css` (rather than `gtk-3.0/`) excludes `/usr/share/themes/{Default,Emacs}`, which
`gtk3` ships with only `gtk-3.0/gtk-keys.css`. The icon rule excludes `/usr/share/icons/default`
(`Inherits=` only) and cursor-only themes. `hicolor` qualifies but is not listed
(`EXCLUDED_ICON_THEMES`): it is the fallback theme icon themes inherit. `Hidden=true` is ignored: `/usr/share/icons/Adwaita`
sets it. `name` is the unlocalized `Name` from `index.theme` (`[Icon Theme]`, else
`[Desktop Entry]`, else `[X-GNOME-Metatheme]`), else the id. Lists are sorted by name
(case-insensitive), then id.

A per-mode row in prefs lists `themeChoices(target, catalog.list(target))` (`src/lib/choices.ts`),
with the `''` item first: `Don’t change` (`DONT_CHANGE`) for `gtk`, `icons`, `cursor`, and
`Default` for `shell` (no `Don’t change` there: `''` is a value it writes). The row selects the `''`
item while the key is `''`; picking it writes `''`. A non-empty key value no scanned theme has
gets the item `<value> (not installed)` after the `''` item, and the row selects it
(`themeChoices(target, list, value)`). `bindThemeKey` (`src/ui/bind.ts`) keeps one
`Gtk.StringList` per row and splices it when the key changes; only a user pick writes the key
(building the page writes nothing). Rule: never replace a row's model inside its own
`notify::selected` emission (gjs segfaults); splice the existing list.

## libadwaita override

Opt-in (`libadwaita-enabled`, default `false`). Themes: `gtk-theme-light` and `gtk-theme-dark`,
independent of `gtk-theme-enabled`. Both modes are kept in place at all times, so a `color-scheme`
change writes nothing. Files (`src/lib/libadwaita.ts` builds the texts; URIs from
`Gio.File.get_uri()`, which percent-encodes `"` and `\`):

- `$XDG_CONFIG_HOME/gtk-4.0/gtk.css` (`gtkCssText`): a regular file with a comment line and
  `@media (prefers-color-scheme: light) { @import url("<uri of light.css>"); }`, the same for
  dark. Its text depends only on the state dir, so it is written once.
- `$XDG_STATE_HOME/user-theme-sync/{light,dark}.css` (`modeCssText`, `libadwaitaModeCssPath`):
  `@import url("<uri of <theme root>/<theme>/gtk-4.0/gtk.css>");` for the first theme root holding
  it (`themeGtk4Css`), empty when the mode's theme is empty or has none (stock Adwaita for that
  mode). Kept current while `libadwaita-enabled` is true, whoever owns `gtk.css` (a user-edited
  copy of ours still imports them); rewritten only when the text changes.

Ownership is by record. `$XDG_STATE_HOME/user-theme-sync/libadwaita-links.json`
(`libadwaitaRecordPath()`; the name is 0.2.0's) maps an entry name of `$XDG_CONFIG_HOME/gtk-4.0`
to its marks: `sha256:<hex>` of a regular file this extension wrote, or an absolute symlink target
(0.2.0's links); an array while a replace is in flight. An entry is ours only if it is recorded and
holds one of its marks (a regular file with that SHA-256, or a symlink with that absolute target).
While enabled, a regular `gtk.css` whose bytes equal the current `gtkCssText` is ours as well
(adopted and recorded: a lost, cleared or unparseable record heals at the next sync). Anything
else is foreign and is never removed or replaced. A recorded entry that no longer matches
is dropped from the record. The per-mode files are not recorded: their dir belongs to this
extension. `planOverride` (`src/lib/libadwaita.ts`) takes the record and returns the new one, which
is at most `gtk.css` → its hash. `syncLibadwaita` (`src/adapters/libadwaita.ts`) does only I/O;
every decision is in `src/lib/libadwaita.ts`:

1. Plan. Enabled: remove every owned entry but `gtk.css` (0.2.0's recorded links: `assets`,
   `windows-assets`, `thumbnail.png`, …) and write each per-mode file whose text differs; then,
   unless `gtk.css` is foreign (`conflict`), write it unless it already holds our hash (replacing
   our older file or 0.2.0's recorded `gtk.css` link). Disabled: remove every owned entry, then
   the per-mode files.
2. Record before act: when the plan has ops, the state file is first written with `intentRecord`
   (previous record ∪ every write's hash). If that write fails, no op runs and the status is
   `error`. A crash or failed op at any later point therefore leaves only entries the next sync
   owns.
3. Each op on an entry re-checks it right before acting (`opStillValid`: a fresh write needs it
   absent; remove/replace need the planned `expect` mark); a changed entry is skipped and logged.
   Files are written with `GLib.file_set_contents` (temp file in the same dir, then rename; a
   symlink at the path is replaced, not followed: verified with a gjs probe on this host).
4. The state file is rewritten to `settledRecord` (from per-op outcomes; also when an op throws)
   and deleted when that is empty. `stateFileChange` compares with the raw file contents, so an
   unparseable or non-canonical file is rewritten after the sync; otherwise the file is written
   only when it changes. With the override disabled, an empty record and no per-mode files,
   `syncLibadwaita` reads the state file and the per-mode paths, checks both themes for
   `gtk-4.0/gtk.css`, and does nothing else.

Known limitations:

- Theme dirs are resolved at a sync (shell start, or a change of `gtk-theme-light`,
  `gtk-theme-dark`, `libadwaita-enabled`). A theme dir removed afterwards makes every switch into
  that mode log `Theme parser error: <mode>.css:…: Failed to import: …` in libadwaita apps and
  fall back to stock for that mode (headless, a running and a freshly started app); a theme
  installed afterwards is used from the next sync (from the code).
- The re-check before an op and the rename are separate syscalls: an entry changed in between
  (first write or removal of `gtk.css`) is replaced or removed (from the code).
- Flatpak apps do not read the host's `~/.config/gtk-4.0/gtk.css` or these files (from the
  sandbox's file access; not run on this host).
- Disabling or uninstalling the extension leaves the files in place (it writes nothing on
  `disable()`); turning `libadwaita-enabled` off removes them.
- Two gnome-shell processes sharing one `HOME` (for example a nested `--devkit` shell beside the
  session shell) can race the record: each reads, plans and writes it without a lock, so one's
  record can overwrite the other's (from the code; not reproduced).

Status (`OverrideStatus`):

- `disabled` — `libadwaita-enabled` false: owned entries and the per-mode files are removed.
- `active` — `gtk.css` is ours (or about to be written) and the per-mode files follow the themes.
- `conflict` — a foreign `gtk.css` (regular file with other bytes, for example ours after a user
  edit; directory; or symlink): it is untouched, other owned entries are removed, the per-mode
  files stay current, the shell logs a warning.
- `error` — `error` holds the message. From `syncLibadwaita`: the intent record could not be
  written (nothing done), an op threw, or the final record could not be written. From
  `inspectLibadwaita`: the plan has ops and `unwritableReason` (`src/adapters/fs.ts`) finds the
  record path a directory or its nearest existing ancestor not a writable directory.

Every plan also carries `themed` per mode: the mode's theme has `gtk-4.0/gtk.css` (`themeGtk4Css`,
whether enabled or not). A mode without it gets an empty per-mode file; the prefs row shows "No GTK
4 styles" from `themed` and the shell logs `stock Adwaita` for it.

Prefs reads the status via `libadwaitaStatus(settings)` (`inspectLibadwaita` for both modes; no
side effects) and shows `conflict` with the occupied entry and `error` with its message.

How GTK loads it, verified on this host (GTK 4.24.2, libadwaita 1.10.0) in the headless session
with a gjs `Adw.Application` reporting widget colors and sampled pixels of its rendered window
(see "Runtime verification"):

- The top-level `~/.config/gtk-4.0/gtk.css` is read once at app start: rewriting it, relinking it,
  or setting `gtk-theme` did not change a running app. An app opened before the override was
  turned on needs a restart once.
- Files it `@import`s are re-read on every `color-scheme` change: a running app showed the new
  theme of a mode at its next switch to that style, and nothing before it.
- `@import` inside `@media (prefers-color-scheme: …)` parses (0 parser errors);
  `@import url(…) <media>;` is not supported. `url()`s inside an imported theme file resolve
  against that file, so no `assets`/`windows-assets` links are needed.
- `~/.config/gtk-4.0/gtk-dark.css` is not loaded; the dark variant comes from `gtk-theme-dark`.
- `Gtk.Settings.gtk_theme_name` reads `Adwaita-empty` in the libadwaita app, so the `gtk` target
  (`gtk-theme`) does not style libadwaita apps.

## Night Light follow

Opt-in (`follow-night-light`, default `false`; prefs row "Dark Style Follows Night Light"). While on,
`org.gnome.desktop.interface color-scheme` follows gsd-color's `NightLightActive`: `prefer-dark`
while it is true, `default` while it is false (`NightLightFollow`,
`src/runtime/nightLightFollow.ts`; `schemeForNightLight`, `src/lib/nightLight.ts`, writes nothing
when the current mode already is the wanted one, so `prefer-light` is not rewritten to `default`).

- Writes happen when the extension starts with the option on, when the switch is turned on (the
  current state) and at each `NightLightActive` transition. A color-scheme change by hand therefore
  stays until the next transition. Other property changes (see the last fact below) write
  nothing, and this extension's own writes need no bookkeeping.
- Turning the switch on also sets `org.gnome.settings-daemon.plugins.color night-light-enabled` true
  (`enableNightLight`, `src/adapters/nightLight.ts`); the schedule keys are not touched. Turning it
  off, or disabling the extension, removes the handlers and the proxy and changes nothing in Night
  Light. Starting the extension with the option on does not turn Night Light on.
- `NightLightWatch` reads `NightLightActive` through a `Gio.DBusProxy` on the session bus
  (`org.gnome.SettingsDaemon.Color`, `/org/gnome/SettingsDaemon/Color`) with `DO_NOT_AUTO_START`.
  While gsd-color is not on the bus nothing is written; when it appears the current state is applied.
  The extension starts before gsd-color at login (`org.gnome.SettingsDaemon.Color.service` has
  `After=gnome-session-initialized.target`), so at login the extension is enabled first (from the unit file).
- Prefs shows the row in the first group of the Style page and writes only its key; the group's description states the
  behavior (see "Architecture" for the row).

`NightLightActive`, verified on this host (`gnome-settings-daemon` 51.1; gsd-color started on a
private session bus without a shell, with the system bus address pointed at a missing socket so geoclue
and colord are not reached; scratch scripts):

- It follows `night-light-enabled` and the schedule, with a smear: with a manual window around now it
  was false with `night-light-enabled` false, true with it true and false again with it false.
  gsd-color sets it true from `schedule_from - smear` until `schedule_to`
  (`gsd_night_light_frac_day_is_between (frac_day, schedule_from - smear, schedule_to)`,
  `plugins/color/gsd-night-light.c` 51.1; `smear` is 1 h, lowered to the shorter of the window and
  its complement). Measured with `night-light-enabled` true, manual window `from` = now + N s,
  `to` = now + 5 h: N = 5400 and 3900 false, N = 3300, 3000, 1800 and 600 true. The dark style
  therefore starts up to 1 h before the "from" time the row shows and ends at "to".
- With `night-light-schedule-automatic` true and no cached location (`night-light-last-coordinates`
  `(91.0, 181.0)`), `Sunrise`/`Sunset` were `-1` and `NightLightActive` followed the manual
  `night-light-schedule-from`/`-to` (true with a window around now, false with one 2 h ahead), as
  gsd-color's source does (`schedule_to <= 0 || schedule_from <= 0` → the manual keys). GNOME Settings'
  Night Light page treats automatic as manual while `org.gnome.system.location enabled` is false
  (`cc-night-light-page.c` 51: "only allow automatic if location is enabled"). The row's subtitle reads
  the keys only, so it still says "Sunset to sunrise" in these cases.
- `DisabledUntilTomorrow` set true (D-Bus, writable) left `NightLightActive` true (`Temperature` went
  to the neutral value). The style does not follow "Disable until tomorrow".
- In the 6 s after `night-light-enabled` was set true it emitted 23 `PropertiesChanged` signals: one
  for `NightLightActive`, 22 for `Temperature` (about 50 ms apart).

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
Run both after any change in `src/ui/` or `src/prefs.ts`.

- `pageCheck.ts` runs `addPages` into an `Adw.PreferencesWindow` with the fake catalog and status:
  the pages Style and Wallpaper in that order and the default size 680x860; no writes while building; the
  wallpaper config dir is absent before building and exists, empty, after; each page's Light/Dark toggle
  drives the other page's toggle; the Style page's toggle
  drives the theme groups and the embedded `WallpaperEditor`'s `mode` before and after forced
  `System.gc()` (the check holds no JS reference to the editor across GC); the Open Mural row
  follows `muralInstalled`, passes a `Gdk.AppLaunchContext` and shows a failed launch as a toast;
  the wallpaper group's description and Per-Monitor Wallpaper hint for each `extensionProblem`;
  rows for values not in the catalog (`(not installed)`, `Don’t change` clears it, external key
  changes rebuild the items); the libadwaita group's switch subtitle and visible rows for
  `disabled`, `active`, `conflict`, `error`, and the mode row's support label following `themed`; the User Themes banner states; the Dark Style Follows Night Light row
  (first group; the subtitle for Night Light off, automatic and manual and its live updates; the switch
  writing only its key; the Night Light Settings button's visibility, launch context and failure
  toast; nothing written to Night Light's schema).
- `lifecycleCheck.ts` covers "Prefs window lifetime": 4 times, `addPages` into an
  `Adw.PreferencesWindow` (fake catalog and status), present, show the Wallpaper page (both pages
  realized), flip the Dark Style Follows Night Light switch and each page's toggle (the other toggle
  and the editor follow), close;
  then 60 rounds of `System.gc()` plus main-loop iteration, and WeakRefs on every window,
  `Adw.PreferencesPage`, `Adw.PreferencesGroup` and `WallpaperEditor` must all be cleared. The
  check calls `WeakRef.deref()` only after the rounds: with a deref in each round the targets
  stayed alive.

## Live-mock workflow

```bash
npm run prefs:host                 # build dist/ + .dev-build/prefs-host.js, then run it
npm run prefs:build                # build only
gjs -m .dev-build/prefs-host.js    # run an existing host build
```

The host is an `Adw.Application` (`NON_UNIQUE`) that opens an `Adw.PreferencesWindow` filled by
`addPages(...)` in `src/ui/page.ts`, as `gnome-extensions prefs` does. On each page an
`Adw.ToggleGroup` (Light/Dark, "Now" badge on the system mode) selects the mode edited by the
theme rows, the libadwaita group and the wallpaper editor; both toggle groups drive one `ModeView`
(`src/ui/modeView.ts`, property `mode`), so switching on one page switches the other.
A `ModeView` is kept alive only by JS references: GTK does not own it and a `GBinding` holds weak
refs, so a `ModeView` held only by `bind_property` bindings is collected by GC and stops
notifying. Rule: no `bind_property` on a `ModeView`. Each toggle group's `notify::active-name`
handler (`modeSwitcherGroup`, `src/ui/perMode.ts`) holds it for the page's lifetime; dependents,
the other toggle group included, use `watch()`, whose handler on the `ModeView` holds what it
updates.
The wallpaper editor (`src/ui/wallpaper.ts`) is Mural's `WallpaperEditor` with
`show_mode_toggle: false`; `ModeView.watch()` sets its `mode`, and the section box holds its widget.
The editor draws its own boxed list (the Default Wallpaper row below the monitor arrangement), so
it is a plain child of the group (`editorSection`), not wrapped in an `Adw.PreferencesRow`. The section
box also holds the two rows, each in its own boxed list (`boxedList`) that hides with it: an empty
list in the group's own listbox draws a line. The "Open Mural" row below the editor shows while
`StatusSnapshot.muralInstalled` and calls
`PrefsStatus.openMural(context)` with its display's `Gdk.AppLaunchContext`; a thrown error shows as a
toast in the nearest `Adw.ToastOverlay` (the `Adw.PreferencesWindow`'s own). Above
the editor, a warning row shows while Per-Monitor Wallpaper's `extensionProblem` is not `ok`
(not installed, not enabled, failed to load, enabled but not running), and the group description
names Per-Monitor Wallpaper as applying the wallpapers only while it is `ok`. The editor is real in
the host too: it reads, watches and writes
`$XDG_CONFIG_HOME/per-monitor-wallpaper/config.json` (`GLib.get_user_config_dir()`), and its
tiles are the display's monitors by connector. Point it at a sandbox config with
`XDG_CONFIG_HOME=/some/dir npm run prefs:host`.
`settings` is a `Gio.Settings` for `org.gnome.shell.extensions.user-theme-sync`, loaded from
`dist/schemas` (resolved relative to the host file) over `Gio.memory_settings_backend_new()`,
seeded with sample values; nothing is written to dconf. Catalog and status are fakes
(`src/dev/fakeCatalog.ts`, `src/dev/fakeStatus.ts`) typed with the `src/lib/` and
`src/adapters/` types; the fake libadwaita status follows `libadwaita-enabled`, the fake
user-owned `gtk.css` and the fake unwritable record, in that order (`disabled`, `conflict`,
`error`, `active`); its `themed` is the fake catalog's `libadwaita` flag of each mode's Legacy apps
theme. The extension need not be
installed. A window opens on the user's display.

In the window: a menu button the host adds to the window's header bar flips fake status
(dark style, User Themes installed / enabled / failed to load, user-owned `~/.config/gtk-4.0/gtk.css`, override
record not writable, Per-Monitor Wallpaper installed / enabled / failed to load, Mural installed,
Mural launch fails). Start-up flags:

```bash
npm run prefs:host -- --style=dark --user-themes=on|off|missing|failed --pmw=on|off|missing|failed --libadwaita=on --conflict=on --error=on --mural=on|off --mural-launch=ok|fail --settings=on|off --settings-launch=ok|fail --night-light=off|auto|manual|missing --size=680x860
```

## Prefs status

`LiveStatus` (`src/adapters/status.ts`) holds a `StatusSnapshot`: `mode` (`currentMode()`),
`userThemes` (`userThemesStatus()` plus `state`: `extensionRunState` of the `state` that
`org.gnome.Shell.Extensions.GetExtensionInfo(uuid)` on `org.gnome.Shell` returns; `unknown` when
it fails), `perMonitorWallpaper` (`perMonitorWallpaperStatus()` plus `state`, the same way),
`libadwaita` (`status`, `conflicts`, `error`, `themed` of `libadwaitaStatus(settings)`, for both modes),
`muralInstalled` (`muralApp() !== null`), `controlCenterInstalled` (`controlCenterApp() !== null`). It re-queries at once on `org.gnome.desktop.interface
color-scheme` and `org.gnome.shell enabled-extensions` / `disabled-extensions` changes and on the
shell's `ExtensionStateChanged` D-Bus signal for User Themes or Per-Monitor Wallpaper (one
subscription, filtered by UUID), and 300 ms
after the last change of this extension's keys, so the shell's override sync has run, or after
the last event of a `Gio.FileMonitor` (`WATCH_MOVES`) on `$XDG_CONFIG_HOME/gtk-4.0` and on
`$XDG_STATE_HOME/user-theme-sync` (the override's state dir); each re-query calls the
subscribers. `GetExtensionInfo` is an async, read-only call (1 s timeout, `NO_AUTO_START`), one
per extension, started by each re-query; starting them cancels the pending ones. Until a call
replies the snapshot keeps that extension's last `state` (`unknown` before the first reply); a
reply with a changed `state` updates the snapshot and calls the subscribers again. Rule: no synchronous D-Bus calls on the prefs UI
thread. A watched dir that does not exist yet is picked up by GLib's inotify backend once
created (about 4 s later in a scratch probe on this host). The theme catalog is scanned once per
prefs window. `destroy()` (on `close-request`) disconnects its 6 handlers (`settings` `changed`,
`color-scheme`, the two extension lists, the two monitors), cancels the monitors and the pending
`GetExtensionInfo` calls, unsubscribes the D-Bus signal and drops the subscribers. `src/prefs.ts`
loads the catalog first; `addPages` disconnects the page handlers and destroys the `LiveStatus`
when building the pages throws.

## Prefs window lifetime

After `close-request` the window, the pages and every widget in them, the embedded
`WallpaperEditor` included, must be collectable (`lifecycleCheck.ts`). A JS handler connected on a
widget stays rooted while the widget's GTK parent holds it (GJS toggle refs), and the handler keeps
alive everything its closure scope (and the enclosing scopes) holds. Rules:

- A handler on a widget must not close over a scope that holds one of the widget's ancestors.
  Build each row in its own function (`themeRow`, `openMuralRow`, `extensionHint`) and let
  `showForMode` (`src/ui/modeView.ts`) own per-mode visibility, so the closure scope holds only
  the row and data.
- Handlers on objects that outlive the window (`settings`, the `libadwaita-enabled` action, the
  status) go into `signals` or the status' subscribers; `addPages` drops both on `close-request`
  (`release` must clear the status' subscribers: `LiveStatus.destroy()`, `FakeStatus.destroy()`).
- `fillPreferencesWindow` is not async and builds no closures itself (helpers `prefsStatus`,
  `releaser`): with the same body in an async function every closed window stayed alive
  (observed in the headless-shell prefs run; `check:gjs` does not cover `src/prefs.ts`).

## Settings contract

Schema `org.gnome.shell.extensions.user-theme-sync`, path
`/org/gnome/shell/extensions/user-theme-sync/`, source
`schemas/org.gnome.shell.extensions.user-theme-sync.gschema.xml`. Per target:
`<target>-enabled` (`b`, default `false`), `<target>-light` and `<target>-dark` (`s`, default
`''`). Plus `libadwaita-enabled` and `follow-night-light` (`b`, default `false`). Key names are in
the Targets table. `org.gnome.settings-daemon.plugins.color` is gsd-color's schema: only
`night-light-enabled` is written, and only when `follow-night-light` is turned on.
Renaming or retyping a key breaks existing users' settings; treat it as a breaking change.

## Dependency on User Themes

The shell theme target writes `org.gnome.shell.extensions.user-theme name`. That key belongs to
GNOME's **User Themes** extension (`user-theme@gnome-shell-extensions.gcampax.github.com`; on this
host its schema is in `/usr/share/glib-2.0/schemas`), which
loads the theme from `~/.themes`, `$XDG_DATA_HOME/themes`, `$XDG_DATA_DIRS/themes`
(`<name>/gnome-shell/gnome-shell.css`). It must be enabled for the shell theme to change. This
extension ships no stylesheet of its own.

The schema is looked up in the default schema source, then in
`gnome-shell/extensions/<uuid>/schemas` under `$XDG_DATA_HOME` and each `$XDG_DATA_DIRS` entry
(`lookupSchema`, `src/adapters/settings.ts`). When it is absent the shell target stays deferred
(User Themes is not `ACTIVE`; from the code); `applyWrites` also skips a missing schema and logs
it. `userThemesStatus()` returns `{ installed, enabled }`: `installed` = schema found; `enabled` =
UUID in `org.gnome.shell enabled-extensions` and not in `disabled-extensions`; prefs adds the
shell-reported `state` (see "Prefs status").

The prefs banner follows the runtime condition: shown while the shell target is on and User
Themes is not `ACTIVE` (`userThemesBannerKind`, `src/lib/extensions.ts`), in this order: not
installed → "…which is not installed"; `ERROR`/`OUT_OF_DATE` → "User Themes failed to load";
not enabled → "Shell themes need the User Themes extension" with an Enable button; enabled but in
another state → "User Themes is enabled but not running". An `unknown` state (D-Bus call failed)
with User Themes enabled hides it. Enable calls `enableUserThemes()` (`src/adapters/settings.ts`),
which writes `enableExtensionLists` (`src/lib/extensions.ts`): the UUID appended to
`enabled-extensions` when absent and removed from `disabled-extensions` when present.

## Relationship to per-monitor-wallpaper and Mural

- **Wallpaper** is not applied by this extension. `../per-monitor-wallpaper` (3.0.0+) follows
  `color-scheme` itself, reading `~/.config/per-monitor-wallpaper/config.json` in the shape
  `{"light":{"default","monitors"},"dark":{"default","monitors"}}`. The legacy flat shape
  (`{"default","monitors"}`) is read as both modes; writers write only the new shape; a missing
  mode or monitor falls back to the other mode.
- **Mural** (`../mural`, GTK4/libadwaita app) — the Wallpaper page embeds Mural's kit
  `WallpaperEditor`, which writes `<mode>.monitors[connector]` of that file when a wallpaper or
  fit mode is picked, and `<mode>.default` from its Default Wallpaper row (a monitor without its own
  entry shows and gets the default; a tile's fit menu has "Use Default", which removes that
  monitor's entry). It emits `entry-written` for those writes too (connector `''` = the default,
  file `''` = a removal); no code in this repo connects to it. Dependency `"mural": "github:raro28/mural#v2.1.0"` (package export `.` →
  `src/kit/index.ts`, TypeScript source type-checked by `npm run check`), bundled by esbuild into
  `dist/prefs.js`. The kit imports `gi://Gly` and `gi://GlyGtk4` (glycin) for thumbnails.
  The Mural app needs no install for the editor; use app >= 2.0.0: v1.0.2's `config.ts` writes a
  top-level `monitors` into a two-mode config, which Per-Monitor Wallpaper ignores once a `light` or
  `dark` block exists (`per-monitor-wallpaper` `src/lib/config.ts`).
  Opening prefs creates `~/.config/per-monitor-wallpaper/` (`$XDG_CONFIG_HOME`; Mural's
  `ConfigStore` constructor, `GLib.mkdir_with_parents`, mode 0755) when it is missing;
  `config.json` is written only when a wallpaper, a default or a fit mode is picked or removed.
  "Open Mural" launches the app (`dev.muy.Mural.desktop`) with the row's display launch context, is
  hidden when it is not installed, and shows a failed launch as a toast.
- The wallpaper group's description names Per-Monitor Wallpaper as applying the wallpapers only
  while it runs (`extensionProblem` of `StatusSnapshot.perMonitorWallpaper` is `ok`); otherwise a
  warning row says it is not installed, not enabled, failed to load, or enabled but not running.
  Installed = `gnome-shell/extensions/per-monitor-wallpaper@ekthor/metadata.json` exists under
  `$XDG_DATA_HOME` or an `$XDG_DATA_DIRS` entry (`perMonitorWallpaperStatus`).

## Install & runtime

`./install.sh` runs `npm ci && npm run build`, symlinks `dist/` to
`~/.local/share/gnome-shell/extensions/user-theme-sync@ekthor`, and attempts
`gnome-extensions enable` (`--copy` to copy, `--uninstall` to disable and remove). On GNOME 51
that command exits 2 for a UUID the running shell has not loaded, so a first install is not
enabled by the script: log out and back in once, then run
`gnome-extensions enable user-theme-sync@ekthor`.

`metadata.json` sets `"session-modes": ["user", "unlock-dialog"]`. Justification: it is needed so
that unlock does not re-apply every target over hand-set themes. The extension draws no UI; on the
lock screen it only keeps its gsettings watchers, and its shell-theme write is deferred while
locked (see "When writes happen" under Targets). With `["user"]` alone the shell disables it on
lock and enables it on unlock, and enable re-applies every target, overwriting hand-set values.
Verified headless (lock via `org.gnome.ScreenSaver.Lock`, unlock via
`SetActive false`, `GetActive` confirmed both): with `unlock-dialog` the state stayed `ACTIVE`
while locked, a `color-scheme` flip while locked was applied, and unlock wrote nothing; with
`["user"]` the state was `INACTIVE` while locked and unlock rewrote a hand-set `icon-theme`.

Rebase on lock after a runtime enable: with a `["user"]`-only extension ahead of this one in the shell's
extension order, enabling this extension at runtime (Extensions app, `gnome-extensions enable`) puts it
after that extension, and the next lock makes the shell disable and re-enable it once, which
re-applies every target and the Night Light state. Reproduced headless (a no-op `["user"]` extension
`aaa@test`; order `[probe, aaa, user-theme-sync]` became `[probe, user-theme-sync]` while locked):
after the first lock `stopped following` and `following` were logged again and a manual `default`
color-scheme and a hand-set `icon-theme` were rewritten to `prefer-dark` and the dark icon theme; the
second lock cycle changed nothing. With both enabled at shell start (the login case; order
`[user-theme-sync, probe, aaa]`) two lock cycles rewrote nothing.

Nested testing: `gnome-shell --devkit` is listed in `gnome-shell --help` on this host and
`mutter-devkit` 51.1 is installed (`rpm -q mutter-devkit`; `/usr/libexec/mutter-devkit`).
Unverified: no devkit session has been run for this repo.

## Runtime verification

Which check covers which code:

| Check | Code it runs | Where |
|---|---|---|
| `npm test` | `src/lib/*` | node, CI |
| `npm run check:gjs` (`pageCheck.ts`, `lifecycleCheck.ts`) | `src/ui/*` with `src/dev/` fakes, `addPages` teardown and collection | gjs on a private broadway display, local |
| Headless shell, backend | `src/extension.ts`, `src/runtime/*` (`NightLightFollow` included), `src/adapters/*` except `status.ts` and `mural.ts` | headless gnome-shell, local, scratch scripts |
| Headless shell, prefs | the real `dist/prefs.js`: `src/prefs.ts`, `LiveStatus`, `launchMural`, `launchNightLightSettings`, `src/ui/*` with the embedded editor | headless gnome-shell, local, scratch scripts |

Headless shell method (scripts are scratch, not in the repo): `env -i` with `HOME`,
`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` set to
throwaway dirs, then `dbus-run-session -- gnome-shell --headless --wayland --no-x11
--virtual-monitor 640x480` (prefs: `--virtual-monitor 1400x1400`, for the embedded editor also
`--virtual-monitor 1280x800`). The private bus activates its own `dconf-service`, which writes
`$XDG_CONFIG_HOME/dconf/user` under the throwaway HOME; the operator's dconf and
`~/.config/gtk-4.0` are not touched (checked after the run). `dist/` is copied to
`$XDG_DATA_HOME/gnome-shell/extensions/user-theme-sync@ekthor` and enabled through
`org.gnome.shell enabled-extensions` before the shell starts; `gsettings --schemadir` drives this
extension's keys and `gnome-extensions enable/disable` the extension. GTK test apps run in that
session with `GDK_BACKEND=wayland WAYLAND_DISPLAY=wayland-0`; no window opens on the operator's
display. The backend checks do not use `org.gnome.Shell.Eval`. The prefs checks drive pointer
input and screenshots through a test-only extension that sets `global.context.unsafe_mode`
(`org.gnome.Shell.Eval` / `org.gnome.Shell.Screenshot`); wallpaper images there are generated.
In this headless shell, clicking the close button of a focused window (also an
`Adw.PreferencesWindow` from a plain gjs script) aborts mutter: `meta_window_unmanage: assertion
failed: (window->display->focus_window != window)`; activating another window first, then
`delete()` on the prefs window, closes it. 0 `JS ERROR` in the shell and prefs logs of every run
below.

### Backend

- Targets, with fake themes: target keys on enable, on `prefer-dark`/`prefer-light`/`default`, on
  active-mode and inactive-mode edits, with an empty value, with a target disabled, with a hand-set
  `gtk-theme`, and across extension disable/enable; `shell-theme-dark ''` wrote `name ''` in dark;
  `hicolor` was absent from the icon list. User Themes logged
  `loading user theme: <fake theme>/gnome-shell/gnome-shell.css` on each shell-target write.
- libadwaita override, with `/usr/share/themes` WhiteSur-Light-blue/-Dark-blue and
  Colloid-Light/-Dark, session dirs under a path with a space and non-ASCII characters (63 checks,
  0 failed; probe: a gjs `Adw.Application` reporting label colors
  and sampled header, content and button pixels of its rendered window, compared with a probe
  started fresh in the same mode): with the override off nothing was written; enabling it wrote
  `gtk.css` (regular file, expected text), `light.css`, `dark.css` and the record with the file's
  SHA-256; an app started in light matched fresh light, and after flips to dark, light, dark it
  matched fresh dark, light, dark each time (WhiteSur differs from stock in both modes); the flips
  left the four files' inodes, mtimes and hashes unchanged and logged nothing. In a running app in
  dark, changing `gtk-theme-dark` and `gtk-theme-light` to Colloid rewrote only the per-mode
  files; the app stayed WhiteSur dark until its next switch, then matched fresh Colloid light, and
  after the switch back fresh Colloid dark. A dark theme without `gtk-4.0` (`Adwaita`) made
  `dark.css` empty and dark equal stock dark. Nautilus followed the same flips and a theme change
  (screenshots). Turning the override off removed `gtk.css` and both per-mode files. Migration:
  0.2.0's link set for WhiteSur-Light-blue plus its record, with `thumbnail.png` replaced by a
  user's link and an unrecorded `settings.ini` file and `extra.png` link: enabling the extension
  removed `assets` and `windows-assets`, replaced the `gtk.css` link by our file, left the three
  user entries unchanged, wrote the record with the hash only, left no temp file; with the override
  off, the same links were all removed and no record was left. Foreign `gtk.css` (regular file;
  symlink to a theme's `gtk.css`; our file after a user edit): untouched, no record written,
  `not ours, left untouched: gtk.css` logged, the per-mode files written and following key
  changes; once moved away, the next key change wrote ours; turning the override off left the
  edited copy and removed the per-mode files. Lock/unlock with a flip while locked, and
  extension disable/enable, left the four files unchanged and logged nothing. 0 `Gtk-CRITICAL` and
  0 CSS parser errors in the probes' stderr. The operator's `~/.config/gtk-4.0`,
  `~/.local/state/user-theme-sync`, dconf file and `color-scheme` were identical before and after.
- Schema-absent path (plain `gjs`, `GSETTINGS_BACKEND=memory`, `GSETTINGS_SCHEMA_DIR` without the
  user-theme schema): `userThemesStatus()` = `{installed:false}` and the shell write returns
  `no-schema`; with the schema compiled only in
  `$XDG_DATA_HOME/gnome-shell/extensions/<uuid>/schemas` it is found and written.
- Record before act, corrupt record (same run): with a regular file at
  `~/.local/state/user-theme-sync`, enabling the override wrote no `gtk.css`, left the file as it
  was, logged `cannot write the record, nothing changed`, and `inspectLibadwaita` (plain `gjs` in
  the session) returned status `error`; with the state dir read-only, a theme change left
  `gtk.css`, the record and both per-mode files unchanged and logged `Permission denied`; once
  writable, the per-mode file was written. A record with junk entries was rewritten canonical with
  `gtk.css` untouched; with an unparseable record the next key change adopted our `gtk.css`
  (unchanged), rewrote the record with its hash and updated `dark.css`. `inspectLibadwaita` also
  returned `active` with no ops, `disabled` and `conflict` in the matching states, with `themed`
  true for both modes.
- Review scenarios (27 checks, 0 failed; fake themes `Fäke Light` (label red) and `Fake Dark #1`
  (label blue) with a relative `url()` asset under a spaced, non-ASCII `XDG_DATA_HOME`): 0.2.0
  links with a `gtk.css` record entry in flight migrated at shell start, a user `gtk-dark.css`
  untouched; a running app flipped light, dark, light with the matching label colors and empty
  stderr. A rule appended to our `gtk.css` (conflict), an unparseable record, and a cleared state
  dir followed by a key change: freshly started apps in light and dark kept the themes' colors
  with no `Failed to import` in stderr; in the last two cases our `gtk.css` was adopted and the
  record rewritten. With the dark theme dir moved away and no sync, a running app's switch to dark
  and a fresh dark app logged `Failed to import` for `dark.css` and used stock dark colors.
- Lock deferral of the shell target: a `color-scheme` flip while locked applied
  `icon-theme` at once and left `name` unchanged; after unlock `name` was written and User Themes
  logged `loading user theme` for it; across three lock cycles and an extension disable while
  locked the shell log had 0 `JS ERROR`.
- Shell write only while User Themes is `ACTIVE` (21 checks, 0 failed): with User Themes
  `INITIALIZED` (not enabled), enabling the shell target wrote `icon-theme` and left `name`
  unchanged; `gnome-extensions enable` made it `ACTIVE` and the deferred `name` for the active
  mode was written; after `gnome-extensions disable` (`INACTIVE`) three `color-scheme` flips and a
  `shell-theme-light` edit wrote `icon-theme` and no `name`; re-enabling wrote the light value then
  current (`''`). The deferral log line appears only for an enabled shell target: none with
  `shell-theme-enabled` false and User Themes `INITIALIZED`, one after enabling the target.
- Night Light follow, with a real gsd-color started on the private bus (24 checks, 0 `JS ERROR`, two
  parallel runs; a "window moved away" step must move `from` more than 1 h ahead, past the smear):
  with the option off, Night Light turning on changed nothing and nothing was logged; turning the
  switch on while `night-light-enabled` was false set it true, wrote `prefer-dark` and left the
  schedule keys as they were; a manual `default` stayed through the `Temperature` signals and through
  `night-light-enabled` false (already light), and `night-light-enabled` true wrote `prefer-dark`,
  false wrote `default`; `DisabledUntilTomorrow` true left `NightLightActive` and the style as
  they were; moving the schedule window to start 2 h ahead (outside `from` minus the 1 h smear) wrote
  `default`, moving it back around now wrote `prefer-dark`; with gsd-color stopped a manual flip stayed, and its restart applied the current
  state; switching off logged `stopped following`, left `night-light-enabled` true and later
  toggles wrote nothing; disabling the extension likewise; enabling it again with the option on and
  Night Light off applied `default` and did not turn Night Light on. Not exercised: a real login
  (gsd-color starting after the shell), a sunset or sunrise transition (the window was moved
  instead).

### Prefs (`gnome-extensions prefs user-theme-sync@ekthor`)

- Two pages (two 1920x1080 virtual monitors, log lines added to the installed copy, 3 open/close
  cycles in light, dark and light, 0 `JS ERROR`, 0 `CRITICAL`): the window opened at 680x860 with the pages
  `style` and `wallpaper`, `visible_page` `style` and the title `User Theme Sync`. The Style page
  did not scroll (753 px content), nor did the Wallpaper page (439 px). Switching to the Wallpaper
  page and flipping its toggle moved the Style page's toggle with it; flipping the Style page's
  toggle back moved both. The Open Mural row and the Night Light Settings button have the
  window's `Adw.ToastOverlay` as their nearest overlay. With the User Themes banner and the
  libadwaita conflict row both shown, the Style page scrolled by 40 px (808 px content, 768 px
  view). The prefs process logged `Gjs-WARNING`: `Type GITypeInfo of property
  Adw.PreferencesWindow::visible-page does not match ... Falling back to slow path` for the getter and
  the setter, once per process.

- Dark Style Follows Night Light row (real prefs, a real gsd-color on the private bus, screenshots through
  the probe extension with `unsafe_mode`): the row is in the first group; the subtitle read
  `Night Light is off`, `Sunset to sunrise` and `21:30 – 05:45` as `night-light-enabled` and
  `night-light-schedule-automatic` changed, without reopening; turning the switch on set
  `night-light-enabled` true and the open window turned dark, and `night-light-enabled` false turned
  it light. A click on the Night Light Settings button (a virtual pointer through the probe) started
  `/usr/bin/gnome-control-center display`, whose window opened on the Displays panel with a "Night
  Light" row (the Night Light page is a sub-page of Displays; `gnome-control-center --list` lists
  `display`, and the `display` panel source (`cc-display-panel.c`, gnome-51 branch) takes no
  argument for it, so the button cannot open it directly). The window opened on the headless
  display only. GNOME Settings needs `XDG_CURRENT_DESKTOP=GNOME` (`gnome-control-center --list`
  printed "only supported under GNOME and Unity" without it). The failure toast is covered by
  `pageCheck.ts` only.
- Theme rows: the rows listed the scanned fake and system themes; picking `Fake Light` /
  `Fake Icons D` for the active mode set the key and the running extension wrote `gtk-theme` /
  `icon-theme`. With `''` keys the Legacy apps, Icons and Cursor rows showed
  `Don’t change` and the Shell row `Default`; the Icons list started with `Don’t change`, the
  Shell list with `Default` and had no `Don’t change`; picking `Don’t change` on Icons set
  `icon-theme-light` from `FakeIconsL` to `''`. With `icon-theme-light` `GoneIcons` the Icons row
  showed `GoneIcons (not installed)` (also listed second in its dropdown); picking `Don’t change`
  set the key to `''`; setting `AlsoGone` from outside showed `AlsoGone (not installed)` without
  reopening. A `dconf dump /` taken before opening prefs on such a value equalled the ones after
  opening and after closing.
- User Themes banner: with User Themes in `disabled-extensions` → "Shell themes need the User
  Themes extension" + Enable; Enable moved the UUID to `enabled-extensions`, User Themes became
  `ACTIVE` and the banner hid; re-adding it to `disabled-extensions` brought the banner back
  without reopening; `org.gnome.shell disable-user-extensions true` (enabled-extensions unchanged,
  state `INACTIVE`, picked up through `ExtensionStateChanged`) → "User Themes is enabled but not
  running", hidden again after reverting; a User Themes copy in
  `$XDG_DATA_HOME/gnome-shell/extensions` whose `enable()` throws (state `ERROR`) → "User Themes
  failed to load", no button.
- libadwaita group (screenshots): with the override active the group showed the new switch
  subtitle, the mode's theme row and no warning row; with prefs open, appending to our
  `~/.config/gtk-4.0/gtk.css` showed the conflict row within 2 s without reopening, restoring its
  contents hid it; moving the state dir away (the record with it) showed the conflict row again,
  restoring it hid it. With WhiteSur-Light-blue as the light theme, the prefs window itself (a
  libadwaita app) was drawn with WhiteSur's title buttons.
- Teardown (log lines added to the installed copy): `close-request` disconnected 14 page handlers
  and 6 `LiveStatus` handlers, both monitors reported `is_cancelled()` true, the D-Bus signal was
  unsubscribed, later key and extension-list changes ran no re-query, and prefs reopened showing
  them.
- Embedded editor and window lifetime (two monitors, a seeded two-mode `config.json` with
  generated images, a `FinalizationRegistry` and a 1 s `System.gc()` timer prepended to the
  installed `prefs.js`): 4 cycles of open, Light/Dark/Light toggle, close in one prefs process;
  `config.json` inode, mtime, size and sha256 and the dir listing were unchanged; all 4 windows
  and 3 editors were finalized before the prefs process exited idle (the editor of the last
  window was not, within the 8 s before exit).
- Mural 2.1.0 editor (real prefs, `gnome-extensions prefs`, two virtual monitors, a seeded two-mode
  v2 `config.json` with generated images, one monitor with its own picture and one inheriting the
  default, a 1 s `System.gc()` timer prepended to the installed `prefs.js`, `GDK_DEBUG=no-portals`
  for GTK's own file dialog because the portal chooser is absent headless): the toggle switched the
  editor Light to Dark and back after the GC wait; the Default Wallpaper row's fit menu wrote
  `dark.default.mode`, the row's file dialog (typed path) wrote `dark.default.file` and kept the
  mode, the tile menu's "Use Default" removed `dark.monitors["Meta-0"]`, the clear button removed
  `dark.default`; the light block was unchanged throughout. 3 more close/open cycles in one prefs
  process: 0 `JS ERROR`, 0 `CRITICAL` in the shell and prefs logs. The editor is a plain child of the
  group because it draws its own boxed list; the screenshot showed the Default Wallpaper list as one
  card, not nested in another card.
- Open Mural: it started `gjs -m /usr/share/mural/mural.js` with `XDG_ACTIVATION_TOKEN` and
  `DESKTOP_STARTUP_ID` in its environment (the `Gdk.AppLaunchContext`; launched with a null
  context, neither is set). A desktop entry whose `Exec` fails to execute did not make `launch()`
  throw on this host (GLib reports no error; a plain gjs probe got `true`), so the toast path is
  covered by `pageCheck.ts` only.
- Per-Monitor Wallpaper (installed in `/usr/share/gnome-shell/extensions` on this host): not
  enabled → description "Wallpapers for the dark style." and the hint "Per-Monitor Wallpaper is
  not enabled"; `gnome-extensions enable` → "Applied by Per-Monitor Wallpaper while the system
  style is dark.", hint hidden, without reopening; `disable-user-extensions true`
  (enabled-extensions unchanged, state `INACTIVE` through `ExtensionStateChanged`) → "Per-Monitor
  Wallpaper is enabled but not running"; reverting hid it.

## Roadmap (not built)

- Per-mode accent color.
- Shared config package between Mural and per-monitor-wallpaper.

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
