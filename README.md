# user-theme-sync@ekthor

A GNOME Shell extension that follows `org.gnome.desktop.interface color-scheme` and applies a
per-mode (light/dark) set of themes and wallpapers.

| | Light | Dark |
|---|---|---|
| Style | ![Style page, light style](docs/screenshots/prefs-style-light.png) | ![Style page, dark style](docs/screenshots/prefs-style-dark.png) |
| Wallpaper | ![Wallpaper page, light style](docs/screenshots/prefs-wallpaper-light.png) | ![Wallpaper page, dark style](docs/screenshots/prefs-wallpaper-dark.png) |

## Features

- Per-mode GTK3, icon, cursor and shell theme.
- Optional libadwaita override: libadwaita apps opened after it is turned on follow each light/dark switch while running.
- Optional Dark Style Follows Night Light: sets `color-scheme` dark while GNOME Night Light is on, light while it is off.
- [Mural](https://github.com/raro28/mural)'s per-monitor wallpaper editor per mode, embedded in the preferences.

## Requires / Works with

| | Needed for | Required |
|---|---|---|
| GNOME Shell 51 | the extension | yes |
| GTK 4, libadwaita, Glycin | the preferences and the wallpaper editor | yes |
| GNOME **User Themes** extension | the shell theme; the other targets work without it | optional |
| **[Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper)** >= 3.0.0 | applying the wallpapers picked in the editor | optional |
| GNOME Settings Daemon (`gsd-color`) | Dark Style Follows Night Light | optional |
| GNOME Settings (`gnome-control-center`) | the Night Light Settings button | optional |
| **[Mural](https://github.com/raro28/mural)** app | the Open Mural row; use >= 2.0.0 (older versions write a top-level `monitors` that [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) ignores). The editor itself is bundled | optional |

## Install

From [COPR](https://copr.fedorainfracloud.org/coprs/raro28/wdm/) (Fedora 45 x86_64):

```bash
sudo dnf copr enable raro28/wdm
sudo dnf install gnome-shell-extension-user-theme-sync
```

The package does not enable the extension. Log out and back in once, then run
`gnome-extensions enable user-theme-sync@ekthor`.

From source:

```bash
./install.sh            # build dist/ and symlink it into the extensions dir (--copy, --uninstall)
```

On GNOME 51 the first install is not enabled by the script. Log out and back in once, then run
`gnome-extensions enable user-theme-sync@ekthor`.

## Development

```bash
npm ci
npm run check && npm run lint && npm test && npm run build
npm run check:gjs       # UI checks on a private display (needs gjs, gtk4-broadwayd, libadwaita)
npm run prefs:host      # preferences UI standalone under gjs
```

## License

[GPL-3.0-or-later](LICENSE)
