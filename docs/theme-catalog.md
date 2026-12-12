# Theme catalog

How installed themes are scanned and listed, and how prefs rows present them.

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
