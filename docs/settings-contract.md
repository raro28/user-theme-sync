# Settings contract

The GSettings schema, key names and types (load-bearing: renaming or retyping a key breaks existing users).

Schema `org.gnome.shell.extensions.user-theme-sync`, path
`/org/gnome/shell/extensions/user-theme-sync/`, source
`schemas/org.gnome.shell.extensions.user-theme-sync.gschema.xml`. Per target:
`<target>-enabled` (`b`, default `false`), `<target>-light` and `<target>-dark` (`s`, default
`''`). Plus `libadwaita-enabled` and `follow-night-light` (`b`, default `false`). Key names are in
the [Targets table](targets.md). `org.gnome.settings-daemon.plugins.color` is gsd-color's schema: only
`night-light-enabled` is written, and only when `follow-night-light` is turned on.
Renaming or retyping a key breaks existing users' settings; treat it as a breaking change.
