# Live-mock workflow

Running the standalone prefs host with a fake catalog and fake status.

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
