# Prefs dev host and GJS checks

Running the standalone prefs host with a fake catalog and status, the `ModeView` and Wallpaper-section rules of `src/ui/`, and what `pageCheck.ts` and `lifecycleCheck.ts` (`npm run check:gjs`) cover.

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
The wallpaper editor (`src/ui/wallpaper.ts`) is [Mural](https://github.com/raro28/mural)'s `WallpaperEditor` with
`show_mode_toggle: false`; `ModeView.watch()` sets its `mode`, and the section box holds its widget.
The editor draws its own boxed list (the Default Wallpaper row below the monitor arrangement), so
it is a plain child of the group (`editorSection`), not wrapped in an `Adw.PreferencesRow`. The section
box also holds the two rows, each in its own boxed list (`boxedList`) that hides with it: an empty
list in the group's own listbox draws a line. The "Open Mural" row below the editor shows while
`StatusSnapshot.muralInstalled` and calls
`PrefsStatus.openMural(context)` with its display's `Gdk.AppLaunchContext`; a thrown error shows as a
toast in the nearest `Adw.ToastOverlay` (the `Adw.PreferencesWindow`'s own). Above
the editor, a warning row shows while [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper)'s
`extensionProblem` is not `ok` (not installed, not enabled, failed to load, enabled but not running), and the group
description names Per-Monitor Wallpaper as applying the wallpapers only while it is `ok`. The editor is real in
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
record not writable, [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) installed / enabled /
failed to load, [Mural](https://github.com/raro28/mural) installed, Mural launch fails). Start-up flags:

```bash
npm run prefs:host -- --style=dark --user-themes=on|off|missing|failed --pmw=on|off|missing|failed --libadwaita=on --conflict=on --error=on --mural=on|off --mural-launch=ok|fail --settings=on|off --settings-launch=ok|fail --night-light=off|auto|manual|missing --size=680x860
```

## GJS check scripts

- `pageCheck.ts` runs `addPages` into an `Adw.PreferencesWindow` with the fake catalog and status:
  the pages Style and Wallpaper in that order and the default size 680x860; no writes while building; the
  wallpaper config dir is absent before building and exists, empty, after; each page's Light/Dark toggle
  drives the other page's toggle; the Style page's toggle
  drives the theme groups and the embedded `WallpaperEditor`'s `mode` before and after forced
  `System.gc()` (the check holds no JS reference to the editor across GC); the Open Mural row
  follows `muralInstalled`, passes a `Gdk.AppLaunchContext` and shows a failed launch as a toast;
  the wallpaper group's description and [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) hint for each `extensionProblem`;
  rows for values not in the catalog (`(not installed)`, `Don’t change` clears it, external key
  changes rebuild the items); the libadwaita group's switch subtitle and visible rows for
  `disabled`, `active`, `conflict`, `error`, and the mode row's support label following `themed`; the User Themes banner states; the Dark Style Follows Night Light row
  (first group; the subtitle for Night Light off, automatic and manual and its live updates; the switch
  writing only its key; the Night Light Settings button's visibility, launch context and failure
  toast; nothing written to Night Light's schema).
- `lifecycleCheck.ts` covers [Prefs window lifetime](prefs-window-lifetime.md): 4 times, `addPages` into an
  `Adw.PreferencesWindow` (fake catalog and status), present, show the Wallpaper page (both pages
  realized), flip the Dark Style Follows Night Light switch and each page's toggle (the other toggle
  and the editor follow), close;
  then 60 rounds of `System.gc()` plus main-loop iteration, and WeakRefs on every window,
  `Adw.PreferencesPage`, `Adw.PreferencesGroup` and `WallpaperEditor` must all be cleared. The
  check calls `WeakRef.deref()` only after the rounds: with a deref in each round the targets
  stayed alive.
