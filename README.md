# user-theme-sync@ekthor

A GNOME Shell extension that follows `org.gnome.desktop.interface color-scheme` and applies a
per-mode (light/dark) GTK3 theme, icon theme, cursor theme, and shell theme.

The shell theme is applied through GNOME's **User Themes** extension (see Requires / Works with).

Optional Dark Style Follows Night Light (off by default; the row shows Night Light's schedule and a
button that opens GNOME Settings' Displays panel): sets `color-scheme` to dark while GNOME
Night Light is on and to light while it is off, at each change of Night Light's state. Turning the
switch on also turns Night Light on (its schedule settings are left as they are). A style picked by
hand stays until Night Light next turns on or off. GNOME turns Night Light on up to an hour before
the schedule's start time, so the dark style starts then. It needs `gsd-color` (GNOME Settings Daemon)
running; without it nothing is written.

Optional libadwaita override (off by default): writes `~/.config/gtk-4.0/gtk.css`, which imports
`~/.local/state/user-theme-sync/light.css` in the light style and `dark.css` in the dark style; each
imports its mode's GTK theme's `gtk-4.0/gtk.css` (empty for a theme without one: stock Adwaita).
libadwaita apps opened after it is turned on follow each light/dark switch while running; a theme
change reaches them at their next switch to that style. The extension changes or removes only a
`gtk.css` whose SHA-256 it recorded in `~/.local/state/user-theme-sync/libadwaita-links.json`, or
one whose bytes equal what it writes; any other `gtk.css` there (also its own after you edit it) is
left untouched, and the per-mode files it may import are still kept current. Symlinks left by
0.2.0's override are removed when they still match its record. Flatpak apps do not read these
files. Disabling or uninstalling the extension leaves the files; turning the override off removes
them.

The preferences embed Mural's per-monitor wallpaper editor for each mode: a wallpaper and fit mode
per monitor, and a Default Wallpaper row for the monitors without their own picture ("Use Default"
in a monitor's menu drops its own). The wallpapers are
applied by the Per-Monitor Wallpaper extension; the preferences say so when it is not installed or
not running. Opening the preferences creates `~/.config/per-monitor-wallpaper/` if it is missing;
its `config.json` is written only when a wallpaper, a default or a fit mode is picked or removed.

Status: work in progress.

The preferences have two pages: Style (Night Light, the themes per mode, libadwaita apps) and
Wallpaper. Each page has a Light/Dark toggle that picks the mode being edited; switching it on one
page switches it on the other.

| | Light | Dark |
|---|---|---|
| Style | ![Style page, light style](docs/screenshots/prefs-style-light.png) | ![Style page, dark style](docs/screenshots/prefs-style-dark.png) |
| Wallpaper | ![Wallpaper page, light style](docs/screenshots/prefs-wallpaper-light.png) | ![Wallpaper page, dark style](docs/screenshots/prefs-wallpaper-dark.png) |

## Requires / Works with

| | Needed for | Required |
|---|---|---|
| GNOME Shell 51 | the extension (`metadata.json` pins `shell-version` to `51`) | yes |
| GTK 4, libadwaita, Glycin (`gi://Gly`, `gi://GlyGtk4`) | the preferences window and its wallpaper editor | yes |
| GNOME's **User Themes** extension | the Shell theme target. Without it the Shell target is not applied (while that target is on, the preferences show a banner with an Enable button); the other targets work | optional |
| **Per-Monitor Wallpaper** >= 3.0.0 | applying the wallpapers picked in the wallpaper section; it reads the `light`/`dark` config the editor writes. The preferences warn while it is not installed, enabled or running | optional |
| GNOME Settings Daemon (`gsd-color`) | Dark Style Follows Night Light: its `NightLightActive` state, and the `night-light-enabled` setting the switch turns on | optional |
| GNOME Settings (`gnome-control-center`) | the Night Light Settings button of that row, shown only when it is installed | optional |
| **Mural** app | the "Open Mural" row, shown only when the app is installed. Use >= 2.0.0: older versions add a top-level `monitors` to a two-mode config, which Per-Monitor Wallpaper ignores | optional |

Mural's wallpaper editor is bundled into the preferences at build time (the `mural` version pinned
in `package.json`); the
Mural app is not needed at runtime.

## Install

```bash
./install.sh            # build dist/ then symlink it into the extensions dir
./install.sh --copy     # copy instead of symlink
./install.sh --uninstall
```

On GNOME 51 the first install is not enabled by the script (`gnome-extensions enable` exits 2 for an
extension the running shell has not loaded). Log out and back in once, then run:

```bash
gnome-extensions enable user-theme-sync@ekthor
```

## Development

```bash
npm ci
npm run check && npm run lint && npm test && npm run build
npm run prefs:host      # run the preferences UI standalone under gjs (in-memory settings)
XDG_CONFIG_HOME=/tmp/sandbox npm run prefs:host   # same, wallpaper editor on a sandbox config
```

The wallpaper editor (Mural's) writes `$XDG_CONFIG_HOME/per-monitor-wallpaper/config.json`,
also in the standalone host.

`npm run check:gjs` (needs `gjs`, `gtk4-broadwayd`, `libadwaita`) runs the Style and Wallpaper page
checks on a private display, including a check that closed preferences windows are collected.

## License

GPL-3.0-or-later.
