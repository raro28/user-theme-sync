# Session modes and nested testing

Why `metadata.json` sets `session-modes` to `["user", "unlock-dialog"]`, the lock re-apply behavior, and nested-shell testing status.

`metadata.json` sets `"session-modes": ["user", "unlock-dialog"]`. Justification: it is needed so
that unlock does not re-apply every target over hand-set themes. The extension draws no UI; on the
lock screen it only keeps its gsettings watchers, and its shell-theme write is deferred while
locked (see the shell-target deferral in [targets.md](targets.md)). With `["user"]` alone the shell disables it on
lock and enables it on unlock, and enable re-applies every target, overwriting hand-set values.
Verified headless (lock via `org.gnome.ScreenSaver.Lock`, unlock via
`SetActive false`, `GetActive` confirmed both): with `unlock-dialog` the state stayed `ACTIVE`
while locked, a `color-scheme` flip while locked was applied, and unlock wrote nothing; with
`["user"]` the state was `INACTIVE` while locked and unlock rewrote a hand-set `icon-theme`.

Rebase on lock after a runtime enable: with a `["user"]`-only extension ahead of this one in the shell's
extension order, enabling this extension at runtime (Extensions app, `gnome-extensions enable`) puts it
after that extension, and the next lock makes the shell disable and re-enable it once, which
re-applies every target and the Night Light state. Reproduced headless (a no-op `["user"]` extension
`aaa@test`; order `[probe, aaa, user-theme-sync]` became `[probe, user-theme-sync]` while locked):
after the first lock `stopped following` and `following` were logged again and a manual `default`
color-scheme and a hand-set `icon-theme` were rewritten to `prefer-dark` and the dark icon theme; the
second lock cycle changed nothing. With both enabled at shell start (the login case; order
`[user-theme-sync, probe, aaa]`) two lock cycles rewrote nothing.

Nested testing: `gnome-shell --devkit` is listed in `gnome-shell --help` on this host and
`mutter-devkit` 51.2 is installed (`rpm -q mutter-devkit`; `/usr/libexec/mutter-devkit`).
Unverified: no devkit session has been run for this repo.
