# Prefs status

How `LiveStatus` collects and refreshes the status shown in prefs.

`LiveStatus` (`src/adapters/status.ts`) holds a `StatusSnapshot`: `mode` (`currentMode()`),
`userThemes` (`userThemesStatus()` plus `state`: `extensionRunState` of the `state` that
`org.gnome.Shell.Extensions.GetExtensionInfo(uuid)` on `org.gnome.Shell` returns; `unknown` when
it fails), `perMonitorWallpaper` (`perMonitorWallpaperStatus()` plus `state`, the same way),
`libadwaita` (`status`, `conflicts`, `error`, `themed` of `libadwaitaStatus(settings)`, for both modes),
`muralInstalled` (`muralApp() !== null`), `controlCenterInstalled` (`controlCenterApp() !== null`). It re-queries at once on `org.gnome.desktop.interface
color-scheme` and `org.gnome.shell enabled-extensions` / `disabled-extensions` changes and on the
shell's `ExtensionStateChanged` D-Bus signal for User Themes or [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) (one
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
