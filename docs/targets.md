# Targets

Which themes this extension writes per mode, the setting keys behind each target, and when writes happen.

`TargetId` (`src/lib/catalog.ts`) and key mapping (`src/lib/targets.ts`):

| `TargetId` | UI label | Written key | Settings keys (this extension) |
|---|---|---|---|
| `gtk` | Legacy apps | `org.gnome.desktop.interface gtk-theme` | `gtk-theme-enabled`, `gtk-theme-light`, `gtk-theme-dark` |
| `icons` | Icons | `org.gnome.desktop.interface icon-theme` | `icon-theme-enabled`, `icon-theme-light`, `icon-theme-dark` |
| `cursor` | Cursor | `org.gnome.desktop.interface cursor-theme` | `cursor-theme-enabled`, `cursor-theme-light`, `cursor-theme-dark` |
| `shell` | Shell | `org.gnome.shell.extensions.user-theme name` | `shell-theme-enabled`, `shell-theme-light`, `shell-theme-dark` |
| — | libadwaita override | `$XDG_CONFIG_HOME/gtk-4.0/gtk.css` and per-mode files in `$XDG_STATE_HOME/user-theme-sync/` (see [libadwaita-override.md](libadwaita-override.md)) | `libadwaita-enabled`; themes from `gtk-theme-light`, `gtk-theme-dark` |
| — | Wallpaper | not written on a mode flip (see [related-projects.md](related-projects.md)) | — |
| — | Dark Style Follows Night Light | `org.gnome.desktop.interface color-scheme` (the input of every row above; see [night-light-follow.md](night-light-follow.md)) | `follow-night-light` |

When writes happen (`src/runtime/themeSync.ts`, routing in `effectOfKeyChange`,
`src/lib/plan.ts`): on extension enable and on each `color-scheme` change, every enabled target's
value for the active mode is written; a key already holding the value is not rewritten. An empty
value is skipped for `gtk`, `icons`, `cursor` (unset) and written for `shell`, where `''` is the
`Default` choice (`TargetSpec.emptyIsValue`; User Themes' `_changeTheme()` sets
`Main.setThemeStylesheet(null)` for an empty name). A change of `<t>-enabled` or `<t>-<active mode>` re-applies target `t` at once;
`<t>-<inactive mode>` writes nothing. `gtk-theme-light`, `gtk-theme-dark` and `libadwaita-enabled`
re-sync the libadwaita override (both modes); a `color-scheme` change does not. Nothing else is
written, so a hand-set `gtk-theme` stays until the next trigger. Extension disable writes nothing
and leaves the override files in place.

The shell target is written only while the screen is unlocked and User Themes' extension state is
`ACTIVE` (`Main.extensionManager.lookup(uuid).state`); otherwise it is deferred (`splitDeferred`,
`src/lib/plan.ts`; `ThemeSync` watches `Main.sessionMode` `updated` and `Main.extensionManager`
`extension-state-changed`, both disconnected in `stop()`). The deferred write then applies the
active mode's value at that time. User Themes absent, not enabled, disabled at runtime, or in an
error state means no `name` write (not enabled and disabled: verified headless, see [runtime-verification.md](runtime-verification.md); absent and error state: from the code). Reason: its `disable()` (on lock, since it
has `session-modes` `["user"]`, or when the user disables it) leaves its `changed::name` handler
connected with `_settings` null, so a `name` write while it is not `ACTIVE` logs `JS ERROR:
TypeError: can't access property "get_string", this._settings is null`. The other targets and the
libadwaita override are applied meanwhile.
