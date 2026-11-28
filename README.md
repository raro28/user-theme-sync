# user-theme-sync@ekthor

A GNOME Shell extension that follows `org.gnome.desktop.interface color-scheme` and applies a
per-mode (light/dark) GTK3 theme, icon theme, cursor theme, and shell theme.

The shell theme is applied through GNOME's **User Themes** extension, which must be enabled.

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
```

## License

GPL-3.0-or-later.
