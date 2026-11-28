# user-theme-sync@ekthor

A GNOME Shell extension that follows `org.gnome.desktop.interface color-scheme` and applies a
per-mode (light/dark) GTK3 theme, icon theme, cursor theme, and shell theme.

The shell theme is applied through GNOME's **User Themes** extension, which must be enabled. The
preferences show a banner with an Enable button while it is not.

Optional libadwaita override (off by default): symlinks the GTK theme's `gtk-4.0/` entries into
`~/.config/gtk-4.0/`. Only links the extension created, recorded in
`~/.local/state/user-theme-sync/libadwaita-links.json`, are ever replaced or removed; existing
files and links there are left untouched. Running libadwaita apps pick up a change on restart.

The preferences embed Mural's per-monitor wallpaper editor for each mode. The wallpapers are
applied by the Per-Monitor Wallpaper extension; the preferences say so when it is not installed or
not running. Opening the preferences creates `~/.config/per-monitor-wallpaper/` if it is missing;
its `config.json` is written only when a wallpaper or fit mode is picked.

Status: work in progress.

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

`npm run check:gjs` (needs `gjs`, `gtk4-broadwayd`, `libadwaita`) runs the preferences page
checks on a private display, including a check that closed preferences windows are collected.

## License

GPL-3.0-or-later.
