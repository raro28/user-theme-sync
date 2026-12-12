# GJS check scripts

What `pageCheck.ts` and `lifecycleCheck.ts` (`npm run check:gjs`) cover.

- `pageCheck.ts` runs `addPages` into an `Adw.PreferencesWindow` with the fake catalog and status:
  the pages Style and Wallpaper in that order and the default size 680x860; no writes while building; the
  wallpaper config dir is absent before building and exists, empty, after; each page's Light/Dark toggle
  drives the other page's toggle; the Style page's toggle
  drives the theme groups and the embedded `WallpaperEditor`'s `mode` before and after forced
  `System.gc()` (the check holds no JS reference to the editor across GC); the Open Mural row
  follows `muralInstalled`, passes a `Gdk.AppLaunchContext` and shows a failed launch as a toast;
  the wallpaper group's description and Per-Monitor Wallpaper hint for each `extensionProblem`;
  rows for values not in the catalog (`(not installed)`, `Don’t change` clears it, external key
  changes rebuild the items); the libadwaita group's switch subtitle and visible rows for
  `disabled`, `active`, `conflict`, `error`, and the mode row's support label following `themed`; the User Themes banner states; the Dark Style Follows Night Light row
  (first group; the subtitle for Night Light off, automatic and manual and its live updates; the switch
  writing only its key; the Night Light Settings button's visibility, launch context and failure
  toast; nothing written to Night Light's schema).
- `lifecycleCheck.ts` covers [prefs-window-lifetime.md](prefs-window-lifetime.md): 4 times, `addPages` into an
  `Adw.PreferencesWindow` (fake catalog and status), present, show the Wallpaper page (both pages
  realized), flip the Dark Style Follows Night Light switch and each page's toggle (the other toggle
  and the editor follow), close;
  then 60 rounds of `System.gc()` plus main-loop iteration, and WeakRefs on every window,
  `Adw.PreferencesPage`, `Adw.PreferencesGroup` and `WallpaperEditor` must all be cleared. The
  check calls `WeakRef.deref()` only after the rounds: with a deref in each round the targets
  stayed alive.
