# Night Light follow

The opt-in follow of gsd-color's NightLightActive and the measured behavior of NightLightActive.

Opt-in (`follow-night-light`, default `false`; prefs row "Dark Style Follows Night Light"). While on,
`org.gnome.desktop.interface color-scheme` follows gsd-color's `NightLightActive`: `prefer-dark`
while it is true, `default` while it is false (`NightLightFollow`,
`src/runtime/nightLightFollow.ts`; `schemeForNightLight`, `src/lib/nightLight.ts`, writes nothing
when the current mode already is the wanted one, so `prefer-light` is not rewritten to `default`).

- Writes happen when the extension starts with the option on, when the switch is turned on (the
  current state) and at each `NightLightActive` transition. A color-scheme change by hand therefore
  stays until the next transition. Other property changes (see the last fact below) write
  nothing, and this extension's own writes need no bookkeeping.
- Turning the switch on also sets `org.gnome.settings-daemon.plugins.color night-light-enabled` true
  (`enableNightLight`, `src/adapters/nightLight.ts`); the schedule keys are not touched. Turning it
  off, or disabling the extension, removes the handlers and the proxy and changes nothing in Night
  Light. Starting the extension with the option on does not turn Night Light on.
- `NightLightWatch` reads `NightLightActive` through a `Gio.DBusProxy` on the session bus
  (`org.gnome.SettingsDaemon.Color`, `/org/gnome/SettingsDaemon/Color`) with `DO_NOT_AUTO_START`.
  While gsd-color is not on the bus nothing is written; when it appears the current state is applied.
  The extension starts before gsd-color at login (`org.gnome.SettingsDaemon.Color.service` has
  `After=gnome-session-initialized.target`), so at login the extension is enabled first (from the unit file).
- Prefs shows the row in the first group of the Style page and writes only its key; the group's description states the
  behavior (see [architecture.md](architecture.md) for the row).

`NightLightActive`, verified on this host (`gnome-settings-daemon` 51.1; gsd-color started on a
private session bus without a shell, with the system bus address pointed at a missing socket so geoclue
and colord are not reached; scratch scripts):

- It follows `night-light-enabled` and the schedule, with a smear: with a manual window around now it
  was false with `night-light-enabled` false, true with it true and false again with it false.
  gsd-color sets it true from `schedule_from - smear` until `schedule_to`
  (`gsd_night_light_frac_day_is_between (frac_day, schedule_from - smear, schedule_to)`,
  `plugins/color/gsd-night-light.c` 51.1; `smear` is 1 h, lowered to the shorter of the window and
  its complement). Measured with `night-light-enabled` true, manual window `from` = now + N s,
  `to` = now + 5 h: N = 5400 and 3900 false, N = 3300, 3000, 1800 and 600 true. The dark style
  therefore starts up to 1 h before the "from" time the row shows and ends at "to".
- With `night-light-schedule-automatic` true and no cached location (`night-light-last-coordinates`
  `(91.0, 181.0)`), `Sunrise`/`Sunset` were `-1` and `NightLightActive` followed the manual
  `night-light-schedule-from`/`-to` (true with a window around now, false with one 2 h ahead), as
  gsd-color's source does (`schedule_to <= 0 || schedule_from <= 0` → the manual keys). GNOME Settings'
  Night Light page treats automatic as manual while `org.gnome.system.location enabled` is false
  (`cc-night-light-page.c` 51: "only allow automatic if location is enabled"). The row's subtitle reads
  the keys only, so it still says "Sunset to sunrise" in these cases.
- `DisabledUntilTomorrow` set true (D-Bus, writable) left `NightLightActive` true (`Temperature` went
  to the neutral value). The style does not follow "Disable until tomorrow".
- In the 6 s after `night-light-enabled` was set true it emitted 23 `PropertiesChanged` signals: one
  for `NightLightActive`, 22 for `Temperature` (about 50 ms apart).
