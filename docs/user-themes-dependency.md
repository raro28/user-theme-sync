# Dependency on User Themes

How the shell theme target depends on GNOME's User Themes extension.

The shell theme target writes `org.gnome.shell.extensions.user-theme name`. That key belongs to
GNOME's **User Themes** extension (`user-theme@gnome-shell-extensions.gcampax.github.com`; on this
host its schema is in `/usr/share/glib-2.0/schemas`), which
loads the theme from `~/.themes`, `$XDG_DATA_HOME/themes`, `$XDG_DATA_DIRS/themes`
(`<name>/gnome-shell/gnome-shell.css`). It must be enabled for the shell theme to change. This
extension ships no stylesheet of its own.

The schema is looked up in the default schema source, then in
`gnome-shell/extensions/<uuid>/schemas` under `$XDG_DATA_HOME` and each `$XDG_DATA_DIRS` entry
(`lookupSchema`, `src/adapters/settings.ts`). When it is absent the shell target stays deferred
(User Themes is not `ACTIVE`; from the code); `applyWrites` also skips a missing schema and logs
it. `userThemesStatus()` returns `{ installed, enabled }`: `installed` = schema found; `enabled` =
UUID in `org.gnome.shell enabled-extensions` and not in `disabled-extensions`; prefs adds the
shell-reported `state` (see [prefs-status.md](prefs-status.md)).

The prefs banner follows the runtime condition: shown while the shell target is on and User
Themes is not `ACTIVE` (`userThemesBannerKind`, `src/lib/extensions.ts`), in this order: not
installed → "…which is not installed"; `ERROR`/`OUT_OF_DATE` → "User Themes failed to load";
not enabled → "Shell themes need the User Themes extension" with an Enable button; enabled but in
another state → "User Themes is enabled but not running". An `unknown` state (D-Bus call failed)
with User Themes enabled hides it. Enable calls `enableUserThemes()` (`src/adapters/settings.ts`),
which writes `enableExtensionLists` (`src/lib/extensions.ts`): the UUID appended to
`enabled-extensions` when absent and removed from `disabled-extensions` when present.
