# Prefs window lifetime

Rules that keep the prefs window and its widgets collectable after close.

After `close-request` the window, the pages and every widget in them, the embedded
`WallpaperEditor` included, must be collectable (`lifecycleCheck.ts`). A JS handler connected on a
widget stays rooted while the widget's GTK parent holds it (GJS toggle refs), and the handler keeps
alive everything its closure scope (and the enclosing scopes) holds. Rules:

- A handler on a widget must not close over a scope that holds one of the widget's ancestors.
  Build each row in its own function (`themeRow`, `openMuralRow`, `extensionHint`) and let
  `showForMode` (`src/ui/modeView.ts`) own per-mode visibility, so the closure scope holds only
  the row and data.
- Handlers on objects that outlive the window (`settings`, the `libadwaita-enabled` action, the
  status) go into `signals` or the status' subscribers; `addPages` drops both on `close-request`
  (`release` must clear the status' subscribers: `LiveStatus.destroy()`, `FakeStatus.destroy()`).
- `fillPreferencesWindow` is not async and builds no closures itself (helpers `prefsStatus`,
  `releaser`): with the same body in an async function every closed window stayed alive
  (observed in the headless-shell prefs run; `check:gjs` does not cover `src/prefs.ts`).
