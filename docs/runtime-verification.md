# Runtime verification

The headless gnome-shell method and the runs performed.

Which check covers which code:

| Check | Code it runs | Where |
|---|---|---|
| `npm test` | `src/lib/*` | node, CI |
| `npm run check:gjs` (`pageCheck.ts`, `lifecycleCheck.ts`) | `src/ui/*` with `src/dev/` fakes, `addPages` teardown and collection | gjs on a private broadway display, local |
| Headless shell, backend | `src/extension.ts`, `src/runtime/*` (`NightLightFollow` included), `src/adapters/*` except `status.ts` and `mural.ts` | headless gnome-shell, local, scratch scripts |
| Headless shell, prefs | the real `dist/prefs.js`: `src/prefs.ts`, `LiveStatus`, `launchMural`, `launchNightLightSettings`, `src/ui/*` with the embedded editor | headless gnome-shell, local, scratch scripts |

Headless shell method (scripts are scratch, not in the repo): `env -i` with `HOME`,
`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` set to
throwaway dirs, then `dbus-run-session -- gnome-shell --headless --wayland --no-x11
--virtual-monitor 640x480` (prefs: `--virtual-monitor 1400x1400`, for the embedded editor also
`--virtual-monitor 1280x800`). The private bus activates its own `dconf-service`, which writes
`$XDG_CONFIG_HOME/dconf/user` under the throwaway HOME; the operator's dconf and
`~/.config/gtk-4.0` are not touched (checked after the run). `dist/` is copied to
`$XDG_DATA_HOME/gnome-shell/extensions/user-theme-sync@ekthor` and enabled through
`org.gnome.shell enabled-extensions` before the shell starts; `gsettings --schemadir` drives this
extension's keys and `gnome-extensions enable/disable` the extension. GTK test apps run in that
session with `GDK_BACKEND=wayland WAYLAND_DISPLAY=wayland-0`; no window opens on the operator's
display. The backend checks do not use `org.gnome.Shell.Eval`. The prefs checks drive pointer
input and screenshots through a test-only extension that sets `global.context.unsafe_mode`
(`org.gnome.Shell.Eval` / `org.gnome.Shell.Screenshot`); wallpaper images there are generated.
In this headless shell, clicking the close button of a focused window (also an
`Adw.PreferencesWindow` from a plain gjs script) aborts mutter: `meta_window_unmanage: assertion
failed: (window->display->focus_window != window)`; activating another window first, then
`delete()` on the prefs window, closes it. 0 `JS ERROR` in the shell and prefs logs of every run
below.

## Backend

- Targets, with fake themes: target keys on enable, on `prefer-dark`/`prefer-light`/`default`, on
  active-mode and inactive-mode edits, with an empty value, with a target disabled, with a hand-set
  `gtk-theme`, and across extension disable/enable; `shell-theme-dark ''` wrote `name ''` in dark;
  `hicolor` was absent from the icon list. User Themes logged
  `loading user theme: <fake theme>/gnome-shell/gnome-shell.css` on each shell-target write.
- libadwaita override, with `/usr/share/themes` WhiteSur-Light-blue/-Dark-blue and
  Colloid-Light/-Dark, session dirs under a path with a space and non-ASCII characters (63 checks,
  0 failed; probe: a gjs `Adw.Application` reporting label colors
  and sampled header, content and button pixels of its rendered window, compared with a probe
  started fresh in the same mode): with the override off nothing was written; enabling it wrote
  `gtk.css` (regular file, expected text), `light.css`, `dark.css` and the record with the file's
  SHA-256; an app started in light matched fresh light, and after flips to dark, light, dark it
  matched fresh dark, light, dark each time (WhiteSur differs from stock in both modes); the flips
  left the four files' inodes, mtimes and hashes unchanged and logged nothing. In a running app in
  dark, changing `gtk-theme-dark` and `gtk-theme-light` to Colloid rewrote only the per-mode
  files; the app stayed WhiteSur dark until its next switch, then matched fresh Colloid light, and
  after the switch back fresh Colloid dark. A dark theme without `gtk-4.0` (`Adwaita`) made
  `dark.css` empty and dark equal stock dark. Nautilus followed the same flips and a theme change
  (screenshots). Turning the override off removed `gtk.css` and both per-mode files. Migration:
  0.2.0's link set for WhiteSur-Light-blue plus its record, with `thumbnail.png` replaced by a
  user's link and an unrecorded `settings.ini` file and `extra.png` link: enabling the extension
  removed `assets` and `windows-assets`, replaced the `gtk.css` link by our file, left the three
  user entries unchanged, wrote the record with the hash only, left no temp file; with the override
  off, the same links were all removed and no record was left. Foreign `gtk.css` (regular file;
  symlink to a theme's `gtk.css`; our file after a user edit): untouched, no record written,
  `not ours, left untouched: gtk.css` logged, the per-mode files written and following key
  changes; once moved away, the next key change wrote ours; turning the override off left the
  edited copy and removed the per-mode files. Lock/unlock with a flip while locked, and
  extension disable/enable, left the four files unchanged and logged nothing. 0 `Gtk-CRITICAL` and
  0 CSS parser errors in the probes' stderr. The operator's `~/.config/gtk-4.0`,
  `~/.local/state/user-theme-sync`, dconf file and `color-scheme` were identical before and after.
- Schema-absent path (plain `gjs`, `GSETTINGS_BACKEND=memory`, `GSETTINGS_SCHEMA_DIR` without the
  user-theme schema): `userThemesStatus()` = `{installed:false}` and the shell write returns
  `no-schema`; with the schema compiled only in
  `$XDG_DATA_HOME/gnome-shell/extensions/<uuid>/schemas` it is found and written.
- Record before act, corrupt record (same run): with a regular file at
  `~/.local/state/user-theme-sync`, enabling the override wrote no `gtk.css`, left the file as it
  was, logged `cannot write the record, nothing changed`, and `inspectLibadwaita` (plain `gjs` in
  the session) returned status `error`; with the state dir read-only, a theme change left
  `gtk.css`, the record and both per-mode files unchanged and logged `Permission denied`; once
  writable, the per-mode file was written. A record with junk entries was rewritten canonical with
  `gtk.css` untouched; with an unparseable record the next key change adopted our `gtk.css`
  (unchanged), rewrote the record with its hash and updated `dark.css`. `inspectLibadwaita` also
  returned `active` with no ops, `disabled` and `conflict` in the matching states, with `themed`
  true for both modes.
- Review scenarios (27 checks, 0 failed; fake themes `Fäke Light` (label red) and `Fake Dark #1`
  (label blue) with a relative `url()` asset under a spaced, non-ASCII `XDG_DATA_HOME`): 0.2.0
  links with a `gtk.css` record entry in flight migrated at shell start, a user `gtk-dark.css`
  untouched; a running app flipped light, dark, light with the matching label colors and empty
  stderr. A rule appended to our `gtk.css` (conflict), an unparseable record, and a cleared state
  dir followed by a key change: freshly started apps in light and dark kept the themes' colors
  with no `Failed to import` in stderr; in the last two cases our `gtk.css` was adopted and the
  record rewritten. With the dark theme dir moved away and no sync, a running app's switch to dark
  and a fresh dark app logged `Failed to import` for `dark.css` and used stock dark colors.
- Lock deferral of the shell target: a `color-scheme` flip while locked applied
  `icon-theme` at once and left `name` unchanged; after unlock `name` was written and User Themes
  logged `loading user theme` for it; across three lock cycles and an extension disable while
  locked the shell log had 0 `JS ERROR`.
- Shell write only while User Themes is `ACTIVE` (21 checks, 0 failed): with User Themes
  `INITIALIZED` (not enabled), enabling the shell target wrote `icon-theme` and left `name`
  unchanged; `gnome-extensions enable` made it `ACTIVE` and the deferred `name` for the active
  mode was written; after `gnome-extensions disable` (`INACTIVE`) three `color-scheme` flips and a
  `shell-theme-light` edit wrote `icon-theme` and no `name`; re-enabling wrote the light value then
  current (`''`). The deferral log line appears only for an enabled shell target: none with
  `shell-theme-enabled` false and User Themes `INITIALIZED`, one after enabling the target.
- Night Light follow, with a real gsd-color started on the private bus (24 checks, 0 `JS ERROR`, two
  parallel runs; a "window moved away" step must move `from` more than 1 h ahead, past the smear):
  with the option off, Night Light turning on changed nothing and nothing was logged; turning the
  switch on while `night-light-enabled` was false set it true, wrote `prefer-dark` and left the
  schedule keys as they were; a manual `default` stayed through the `Temperature` signals and through
  `night-light-enabled` false (already light), and `night-light-enabled` true wrote `prefer-dark`,
  false wrote `default`; `DisabledUntilTomorrow` true left `NightLightActive` and the style as
  they were; moving the schedule window to start 2 h ahead (outside `from` minus the 1 h smear) wrote
  `default`, moving it back around now wrote `prefer-dark`; with gsd-color stopped a manual flip stayed, and its restart applied the current
  state; switching off logged `stopped following`, left `night-light-enabled` true and later
  toggles wrote nothing; disabling the extension likewise; enabling it again with the option on and
  Night Light off applied `default` and did not turn Night Light on. Not exercised: a real login
  (gsd-color starting after the shell), a sunset or sunrise transition (the window was moved
  instead).

## Prefs (`gnome-extensions prefs user-theme-sync@ekthor`)

- Two pages (two 1920x1080 virtual monitors, log lines added to the installed copy, 3 open/close
  cycles in light, dark and light, 0 `JS ERROR`, 0 `CRITICAL`): the window opened at 680x860 with the pages
  `style` and `wallpaper`, `visible_page` `style` and the title `User Theme Sync`. The Style page
  did not scroll (753 px content), nor did the Wallpaper page (439 px). Switching to the Wallpaper
  page and flipping its toggle moved the Style page's toggle with it; flipping the Style page's
  toggle back moved both. The Open Mural row and the Night Light Settings button have the
  window's `Adw.ToastOverlay` as their nearest overlay. With the User Themes banner and the
  libadwaita conflict row both shown, the Style page scrolled by 40 px (808 px content, 768 px
  view). The prefs process logged `Gjs-WARNING`: `Type GITypeInfo of property
  Adw.PreferencesWindow::visible-page does not match ... Falling back to slow path` for the getter and
  the setter, once per process.

- Dark Style Follows Night Light row (real prefs, a real gsd-color on the private bus, screenshots through
  the probe extension with `unsafe_mode`): the row is in the first group; the subtitle read
  `Night Light is off`, `Sunset to sunrise` and `21:30 – 05:45` as `night-light-enabled` and
  `night-light-schedule-automatic` changed, without reopening; turning the switch on set
  `night-light-enabled` true and the open window turned dark, and `night-light-enabled` false turned
  it light. A click on the Night Light Settings button (a virtual pointer through the probe) started
  `/usr/bin/gnome-control-center display`, whose window opened on the Displays panel with a "Night
  Light" row (the Night Light page is a sub-page of Displays; `gnome-control-center --list` lists
  `display`, and the `display` panel source (`cc-display-panel.c`, gnome-51 branch) takes no
  argument for it, so the button cannot open it directly). The window opened on the headless
  display only. GNOME Settings needs `XDG_CURRENT_DESKTOP=GNOME` (`gnome-control-center --list`
  printed "only supported under GNOME and Unity" without it). The failure toast is covered by
  `pageCheck.ts` only.
- Theme rows: the rows listed the scanned fake and system themes; picking `Fake Light` /
  `Fake Icons D` for the active mode set the key and the running extension wrote `gtk-theme` /
  `icon-theme`. With `''` keys the Legacy apps, Icons and Cursor rows showed
  `Don’t change` and the Shell row `Default`; the Icons list started with `Don’t change`, the
  Shell list with `Default` and had no `Don’t change`; picking `Don’t change` on Icons set
  `icon-theme-light` from `FakeIconsL` to `''`. With `icon-theme-light` `GoneIcons` the Icons row
  showed `GoneIcons (not installed)` (also listed second in its dropdown); picking `Don’t change`
  set the key to `''`; setting `AlsoGone` from outside showed `AlsoGone (not installed)` without
  reopening. A `dconf dump /` taken before opening prefs on such a value equalled the ones after
  opening and after closing.
- User Themes banner: with User Themes in `disabled-extensions` → "Shell themes need the User
  Themes extension" + Enable; Enable moved the UUID to `enabled-extensions`, User Themes became
  `ACTIVE` and the banner hid; re-adding it to `disabled-extensions` brought the banner back
  without reopening; `org.gnome.shell disable-user-extensions true` (enabled-extensions unchanged,
  state `INACTIVE`, picked up through `ExtensionStateChanged`) → "User Themes is enabled but not
  running", hidden again after reverting; a User Themes copy in
  `$XDG_DATA_HOME/gnome-shell/extensions` whose `enable()` throws (state `ERROR`) → "User Themes
  failed to load", no button.
- libadwaita group (screenshots): with the override active the group showed the new switch
  subtitle, the mode's theme row and no warning row; with prefs open, appending to our
  `~/.config/gtk-4.0/gtk.css` showed the conflict row within 2 s without reopening, restoring its
  contents hid it; moving the state dir away (the record with it) showed the conflict row again,
  restoring it hid it. With WhiteSur-Light-blue as the light theme, the prefs window itself (a
  libadwaita app) was drawn with WhiteSur's title buttons.
- Teardown (log lines added to the installed copy): `close-request` disconnected 14 page handlers
  and 6 `LiveStatus` handlers, both monitors reported `is_cancelled()` true, the D-Bus signal was
  unsubscribed, later key and extension-list changes ran no re-query, and prefs reopened showing
  them.
- Embedded editor and window lifetime (two monitors, a seeded two-mode `config.json` with
  generated images, a `FinalizationRegistry` and a 1 s `System.gc()` timer prepended to the
  installed `prefs.js`): 4 cycles of open, Light/Dark/Light toggle, close in one prefs process;
  `config.json` inode, mtime, size and sha256 and the dir listing were unchanged; all 4 windows
  and 3 editors were finalized before the prefs process exited idle (the editor of the last
  window was not, within the 8 s before exit).
- [Mural](https://github.com/raro28/mural) 2.1.0 editor (real prefs, `gnome-extensions prefs`, two virtual
  monitors, a seeded two-mode v2 `config.json` with generated images, one monitor with its own picture and one
  inheriting the default, a 1 s `System.gc()` timer prepended to the installed `prefs.js`, `GDK_DEBUG=no-portals`
  for GTK's own file dialog because the portal chooser is absent headless): the toggle switched the
  editor Light to Dark and back after the GC wait; the Default Wallpaper row's fit menu wrote
  `dark.default.mode`, the row's file dialog (typed path) wrote `dark.default.file` and kept the
  mode, the tile menu's "Use Default" removed `dark.monitors["Meta-0"]`, the clear button removed
  `dark.default`; the light block was unchanged throughout. 3 more close/open cycles in one prefs
  process: 0 `JS ERROR`, 0 `CRITICAL` in the shell and prefs logs. The editor is a plain child of the
  group because it draws its own boxed list; the screenshot showed the Default Wallpaper list as one
  card, not nested in another card.
- Mural 2.2.0 editor (real prefs, `gnome-extensions prefs`, two virtual monitors, `dist/` built from the
  `package-lock.json` commit `6858dc9`, a seeded two-mode `config.json` with generated images: Light with a default and
  an own entry for `Meta-0`, Dark with an own entry for `Meta-0` and no default; the Extensions app activated through a
  private D-Bus service file whose wrapper keeps its stderr, a driver prepended to the installed `prefs.js` that opened
  each tile's fit-mode popover and logged its labels, `Main.overview.hide()` through `Eval`, screenshots through the
  probe extension): the Wallpaper page showed the editor (two tiles, Default Wallpaper row, Open Mural). The `Meta-0`
  popover listed Zoom, Fill, Fit, Center and "Use Default" in Light and "Inherit" in Dark; `Meta-1` (inheriting) had no
  removal item in either. Activating `tile.use-default` (Light) and `tile.inherit` (Dark) removed `light.monitors["Meta-0"]` and
  `dark.monitors["Meta-0"]` and left `light.default`. 3 open/close cycles in one prefs process (each: Wallpaper page,
  Light and Dark toggle, every popover): the labels were identical in each cycle; 0 `JS ERROR`, 0 `CRITICAL` in the shell and
  prefs logs. Not re-run on 2.2.0: the Default Wallpaper row's fit menu, its file dialog and clear button, the GC wait,
  and the no-op click (a removal of an already removed entry) that emits no `entry-written`.
- Open Mural: it started `gjs -m /usr/share/mural/mural.js` with `XDG_ACTIVATION_TOKEN` and
  `DESKTOP_STARTUP_ID` in its environment (the `Gdk.AppLaunchContext`; launched with a null
  context, neither is set). A desktop entry whose `Exec` fails to execute did not make `launch()`
  throw on this host (GLib reports no error; a plain gjs probe got `true`), so the toast path is
  covered by `pageCheck.ts` only.
- [Per-Monitor Wallpaper](https://github.com/raro28/per-monitor-wallpaper) (installed in
  `/usr/share/gnome-shell/extensions` on this host): not enabled → description "Wallpapers for the dark style." and
  the hint "Per-Monitor Wallpaper is not enabled"; `gnome-extensions enable` → "Applied by Per-Monitor Wallpaper
  while the system style is dark.", hint hidden, without reopening; `disable-user-extensions true`
  (enabled-extensions unchanged, state `INACTIVE` through `ExtensionStateChanged`) → "Per-Monitor
  Wallpaper is enabled but not running"; reverting hid it.
