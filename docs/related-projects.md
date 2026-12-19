# Relationship to per-monitor-wallpaper and Mural

How wallpaper handling is split between this extension,
[per-monitor-wallpaper](https://github.com/raro28/per-monitor-wallpaper) and
[Mural](https://github.com/raro28/mural). Sibling paths ([`../mural`](https://github.com/raro28/mural),
[`../per-monitor-wallpaper`](https://github.com/raro28/per-monitor-wallpaper)) are relative to the repo root.

- **Wallpaper** is not applied by this extension.
  [`../per-monitor-wallpaper`](https://github.com/raro28/per-monitor-wallpaper) (3.0.0+) follows `color-scheme`
  itself, reading `~/.config/per-monitor-wallpaper/config.json` in the shape
  `{"light":{"default","monitors"},"dark":{"default","monitors"}}`. The legacy flat shape
  (`{"default","monitors"}`) is read as both modes; writers write only the new shape; a missing mode or monitor
  falls back to the other mode.
- **[Mural](https://github.com/raro28/mural)** ([`../mural`](https://github.com/raro28/mural), GTK4/libadwaita app) — the Wallpaper
  page embeds Mural's kit `WallpaperEditor`, which writes `<mode>.monitors[connector]` of that file when a wallpaper or
  fit mode is picked, and `<mode>.default` from its Default Wallpaper row (a monitor without its own
  entry shows and gets the default; a tile's fit menu has "Use Default", or "Inherit" while the edited style has no default, which
  removes that monitor's entry). It emits `entry-written` for those writes too (connector `''` = the default,
  file `''` = a removal), not for a removal of an entry that is already gone; no code in this repo connects to it. Dependency `"mural": "github:raro28/mural#v2.2.0"` (package export `.` →
  [`src/kit/index.ts`](https://github.com/raro28/mural/blob/main/src/kit/index.ts), TypeScript source type-checked by `npm run check`),
  bundled by esbuild into `dist/prefs.js`. The kit imports `gi://Gly` and `gi://GlyGtk4` (glycin) for thumbnails.
  The Mural app needs no install for the editor; use app >= 2.0.0: v1.0.2's `config.ts` writes a
  top-level `monitors` into a two-mode config, which [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) ignores
  once a `light` or `dark` block exists (`per-monitor-wallpaper`
  [`src/lib/config.ts`](https://github.com/raro28/per-monitor-wallpaper/blob/main/src/lib/config.ts)). Opening prefs creates
  `~/.config/per-monitor-wallpaper/` (`$XDG_CONFIG_HOME`; Mural's `ConfigStore` constructor, `GLib.mkdir_with_parents`, mode 0755) when
  it is missing; `config.json` is written only when a wallpaper, a default or a fit mode is picked or removed.
  "Open Mural" launches the app (`dev.muy.Mural.desktop`) with the row's display launch context, is
  hidden when it is not installed, and shows a failed launch as a toast.
- The wallpaper group's description names [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper)
  as applying the wallpapers only while it runs (`extensionProblem` of `StatusSnapshot.perMonitorWallpaper` is
  `ok`); otherwise a warning row says it is not installed, not enabled, failed to load, or enabled but not running.
  Installed = `gnome-shell/extensions/per-monitor-wallpaper@ekthor/metadata.json` exists under
  `$XDG_DATA_HOME` or an `$XDG_DATA_DIRS` entry (`perMonitorWallpaperStatus`).
