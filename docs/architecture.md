# Architecture

Layering (lib, adapters, runtime, ui, dev), entry points, build/type-check setup and the ESLint-enforced import rules.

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
  `NightLightKeys`, `formatHour`, `nightLightSummary`; see [night-light-follow.md](night-light-follow.md)).
- `src/adapters/` — thin Gio/GLib wrappers around `src/lib/`, shared by the shell and prefs
  processes: Gio/GioUnix/GLib/GObject imports only. `fs.ts`, `env.ts` (GLib dirs), `catalog.ts`
  (`loadCatalog`), `settings.ts` (`readSnapshot`, `currentMode`, `applyWrites`, `lookupSchema`,
  `userThemesStatus` and `perMonitorWallpaperStatus` (installed, enabled), `enableUserThemes`),
  `libadwaita.ts` (`themeGtk4Css`, `modeThemes`, `inspectLibadwaita`, `syncLibadwaita`,
  `libadwaitaStatus`), `signals.ts` (`SignalConnections`: handler ids, one `disconnectAll()`),
  `mural.ts` (`muralApp`; `launchMural(context)`: launches the [Mural](https://github.com/raro28/mural) app via
  `GioUnix.DesktopAppInfo` with the caller's `Gio.AppLaunchContext`, throws when it is not
  installed or the launch fails), `controlCenter.ts` (`controlCenterApp`; `launchNightLightSettings(context)`:
  runs `gnome-control-center display`, the panel that holds Night Light), `nightLight.ts`
  (`nightLightSettings`, `readNightLightKeys`, `enableNightLight`, `NightLightWatch`: gsd-color's
  `NightLightActive` through a proxy).
  Prefs-process only: `status.ts` (`LiveStatus`, `StatusSnapshot`, see [prefs-status.md](prefs-status.md)).
- `src/runtime/` — shell-process only. `themeSync.ts` (`ThemeSync`): signal wiring, the deferred shell
  write while locked, and logging. `nightLightFollow.ts` (`NightLightFollow`): the color-scheme writes
  of [night-light-follow.md](night-light-follow.md) and its proxy.
- `src/extension.ts` — shell runtime entry (`Extension` from
  `resource:///org/gnome/shell/extensions/extension.js`). Wiring only: starts/stops `ThemeSync` and
  `NightLightFollow`.
- `src/prefs.ts` — prefs-process entry (`ExtensionPreferences` from
  `resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js`). Wiring only: calls `addPages`
  (`src/ui/page.ts`) with `loadCatalog()`, a `LiveStatus` as `PrefsStatus` (with
  `enableUserThemes`, `launchMural`) and a release that destroys the `LiveStatus` (see [prefs-window-lifetime.md](prefs-window-lifetime.md)).
- `src/ui/` — GTK4/libadwaita widgets. Must not import `resource://` modules, so the
  standalone host can load them. Entry: `addPages(window, settings, catalog, status, nightLight,
  release)` (`src/ui/page.ts`) adds two `Adw.PreferencesPage`s to the `Adw.PreferencesWindow`, which
  shows them in a header-bar view switcher, and sets its default size to 680x860 (each page fits
  without scrolling at 1920x1080, except the Style page with both the User Themes banner and the
  libadwaita conflict row shown, which scrolls about 40 px; see [runtime-verification.md](runtime-verification.md)):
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
  the "from" time, see [night-light-follow.md](night-light-follow.md)). A flat suffix button (icon
  `adw-external-link-symbolic`, tooltip "Night Light Settings") calls
  `PrefsStatus.openNightLightSettings(context)` with its display's `Gdk.AppLaunchContext`; a thrown error
  shows as a toast (`launchOrToast`, `src/ui/toast.ts`, shared with the Open Mural row); it shows while
  `StatusSnapshot.controlCenterInstalled`. The page writes none of gsd-color's keys.
- `src/dev/` — standalone gjs host for `src/ui/` with a fake catalog and fake status, and
  `pageCheck.ts`, `lifecycleCheck.ts` (`npm run check:gjs`, see [prefs-dev-host.md](prefs-dev-host.md))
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
