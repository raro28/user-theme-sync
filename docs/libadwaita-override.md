# libadwaita override

The opt-in libadwaita stylesheet override: files, ownership record, sync plan, status, known limitations and how GTK loads it.

Opt-in (`libadwaita-enabled`, default `false`). Themes: `gtk-theme-light` and `gtk-theme-dark`,
independent of `gtk-theme-enabled`. Both modes are kept in place at all times, so a `color-scheme`
change writes nothing. Files (`src/lib/libadwaita.ts` builds the texts; URIs from
`Gio.File.get_uri()`, which percent-encodes `"` and `\`):

- `$XDG_CONFIG_HOME/gtk-4.0/gtk.css` (`gtkCssText`): a regular file with a comment line and
  `@media (prefers-color-scheme: light) { @import url("<uri of light.css>"); }`, the same for
  dark. Its text depends only on the state dir, so it is written once.
- `$XDG_STATE_HOME/user-theme-sync/{light,dark}.css` (`modeCssText`, `libadwaitaModeCssPath`):
  `@import url("<uri of <theme root>/<theme>/gtk-4.0/gtk.css>");` for the first theme root holding
  it (`themeGtk4Css`), empty when the mode's theme is empty or has none (stock Adwaita for that
  mode). Kept current while `libadwaita-enabled` is true, whoever owns `gtk.css` (a user-edited
  copy of ours still imports them); rewritten only when the text changes.

Ownership is by record. `$XDG_STATE_HOME/user-theme-sync/libadwaita-links.json`
(`libadwaitaRecordPath()`; the name is 0.2.0's) maps an entry name of `$XDG_CONFIG_HOME/gtk-4.0`
to its marks: `sha256:<hex>` of a regular file this extension wrote, or an absolute symlink target
(0.2.0's links); an array while a replace is in flight. An entry is ours only if it is recorded and
holds one of its marks (a regular file with that SHA-256, or a symlink with that absolute target).
While enabled, a regular `gtk.css` whose bytes equal the current `gtkCssText` is ours as well
(adopted and recorded: a lost, cleared or unparseable record heals at the next sync). Anything
else is foreign and is never removed or replaced. A recorded entry that no longer matches
is dropped from the record. The per-mode files are not recorded: their dir belongs to this
extension. `planOverride` (`src/lib/libadwaita.ts`) takes the record and returns the new one, which
is at most `gtk.css` → its hash. `syncLibadwaita` (`src/adapters/libadwaita.ts`) does only I/O;
every decision is in `src/lib/libadwaita.ts`:

1. Plan. Enabled: remove every owned entry but `gtk.css` (0.2.0's recorded links: `assets`,
   `windows-assets`, `thumbnail.png`, …) and write each per-mode file whose text differs; then,
   unless `gtk.css` is foreign (`conflict`), write it unless it already holds our hash (replacing
   our older file or 0.2.0's recorded `gtk.css` link). Disabled: remove every owned entry, then
   the per-mode files.
2. Record before act: when the plan has ops, the state file is first written with `intentRecord`
   (previous record ∪ every write's hash). If that write fails, no op runs and the status is
   `error`. A crash or failed op at any later point therefore leaves only entries the next sync
   owns.
3. Each op on an entry re-checks it right before acting (`opStillValid`: a fresh write needs it
   absent; remove/replace need the planned `expect` mark); a changed entry is skipped and logged.
   Files are written with `GLib.file_set_contents` (temp file in the same dir, then rename; a
   symlink at the path is replaced, not followed: verified with a gjs probe on this host).
4. The state file is rewritten to `settledRecord` (from per-op outcomes; also when an op throws)
   and deleted when that is empty. `stateFileChange` compares with the raw file contents, so an
   unparseable or non-canonical file is rewritten after the sync; otherwise the file is written
   only when it changes. With the override disabled, an empty record and no per-mode files,
   `syncLibadwaita` reads the state file and the per-mode paths, checks both themes for
   `gtk-4.0/gtk.css`, and does nothing else.

Known limitations:

- Theme dirs are resolved at a sync (shell start, or a change of `gtk-theme-light`,
  `gtk-theme-dark`, `libadwaita-enabled`). A theme dir removed afterwards makes every switch into
  that mode log `Theme parser error: <mode>.css:…: Failed to import: …` in libadwaita apps and
  fall back to stock for that mode (headless, a running and a freshly started app); a theme
  installed afterwards is used from the next sync (from the code).
- The re-check before an op and the rename are separate syscalls: an entry changed in between
  (first write or removal of `gtk.css`) is replaced or removed (from the code).
- Flatpak apps do not read the host's `~/.config/gtk-4.0/gtk.css` or these files (from the
  sandbox's file access; not run on this host).
- Disabling or uninstalling the extension leaves the files in place (it writes nothing on
  `disable()`); turning `libadwaita-enabled` off removes them.
- Two gnome-shell processes sharing one `HOME` (for example a nested `--devkit` shell beside the
  session shell) can race the record: each reads, plans and writes it without a lock, so one's
  record can overwrite the other's (from the code; not reproduced).

Status (`OverrideStatus`):

- `disabled` — `libadwaita-enabled` false: owned entries and the per-mode files are removed.
- `active` — `gtk.css` is ours (or about to be written) and the per-mode files follow the themes.
- `conflict` — a foreign `gtk.css` (regular file with other bytes, for example ours after a user
  edit; directory; or symlink): it is untouched, other owned entries are removed, the per-mode
  files stay current, the shell logs a warning.
- `error` — `error` holds the message. From `syncLibadwaita`: the intent record could not be
  written (nothing done), an op threw, or the final record could not be written. From
  `inspectLibadwaita`: the plan has ops and `unwritableReason` (`src/adapters/fs.ts`) finds the
  record path a directory or its nearest existing ancestor not a writable directory.

Every plan also carries `themed` per mode: the mode's theme has `gtk-4.0/gtk.css` (`themeGtk4Css`,
whether enabled or not). A mode without it gets an empty per-mode file; the prefs row shows "No GTK
4 styles" from `themed` and the shell logs `stock Adwaita` for it.

Prefs reads the status via `libadwaitaStatus(settings)` (`inspectLibadwaita` for both modes; no
side effects) and shows `conflict` with the occupied entry and `error` with its message.

How GTK loads it, verified on this host (GTK 4.24.2, libadwaita 1.10.0) in the headless session
with a gjs `Adw.Application` reporting widget colors and sampled pixels of its rendered window
(see [runtime-verification.md](runtime-verification.md)):

- The top-level `~/.config/gtk-4.0/gtk.css` is read once at app start: rewriting it, relinking it,
  or setting `gtk-theme` did not change a running app. An app opened before the override was
  turned on needs a restart once.
- Files it `@import`s are re-read on every `color-scheme` change: a running app showed the new
  theme of a mode at its next switch to that style, and nothing before it.
- `@import` inside `@media (prefers-color-scheme: …)` parses (0 parser errors);
  `@import url(…) <media>;` is not supported. `url()`s inside an imported theme file resolve
  against that file, so no `assets`/`windows-assets` links are needed.
- `~/.config/gtk-4.0/gtk-dark.css` is not loaded; the dark variant comes from `gtk-theme-dark`.
- `Gtk.Settings.gtk_theme_name` reads `Adwaita-empty` in the libadwaita app, so the `gtk` target
  (`gtk-theme`) does not style libadwaita apps.
