import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Flat config replaces (does not merge) a rule's options per file, so each block below lists every
// restriction for the files it covers.
const GI_UI = ['gi://Gtk', 'gi://Gtk?*', 'gi://Gdk', 'gi://Gdk?*', 'gi://Adw', 'gi://Adw?*'];
const GI_UI_MSG = 'Gtk/Gdk/Adw are not available in the shell process; use them only in src/ui, src/prefs.ts, src/dev.';
const NO_GI_UI = { group: GI_UI, message: GI_UI_MSG };
const NO_UI_DIR = { regex: '^(\\.\\.?/)+ui(/|$)', message: 'src/ui is prefs-only (Gtk/Adw); shell-side code must not import it.' };
const NO_STATUS = {
  regex: '^(\\.\\.?/)+(adapters/)?status(\\.js)?$',
  message: 'src/adapters/status.ts is prefs-only (D-Bus, file monitors); shell-side code must not import it.',
};
const NO_MURAL = { group: ['mural', 'mural/*'], message: 'Mural is GTK UI: import it only in src/ui, src/dev.' };
const NO_DYNAMIC_GI_UI = {
  selector: 'ImportExpression[source.value=/^gi:\\/\\/(Gtk|Gdk|Adw)(\\?|$)/]',
  message: GI_UI_MSG,
};

export default tseslint.config(
  { ignores: ['dist/', '.test-build/', '.dev-build/', 'node_modules/'] },
  {
    files: ['src/**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        // GJS ambient globals.
        log: 'readonly',
        console: 'readonly',
        globalThis: 'readonly',
      },
    },
  },
  {
    // Every file outside src/ui, src/prefs.ts, src/dev: no Gtk/Gdk/Adw (static or dynamic), no
    // src/ui, no src/adapters/status.ts.
    files: ['src/**/*.ts'],
    ignores: ['src/ui/**', 'src/prefs.ts', 'src/dev/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_GI_UI, NO_UI_DIR, NO_STATUS, NO_MURAL] }],
      'no-restricted-syntax': ['error', NO_DYNAMIC_GI_UI],
    },
  },
  {
    // src/adapters runs in both the shell and the prefs process: Gio/GioUnix/GLib/GObject only, no src/ui,
    // no status.ts (prefs-only).
    files: ['src/adapters/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['gi://*', '!gi://Gio', '!gi://Gio?*', '!gi://GioUnix', '!gi://GioUnix?*', '!gi://GLib', '!gi://GLib?*', '!gi://GObject', '!gi://GObject?*', 'resource://**'],
            message: 'src/adapters is shared by the shell and prefs processes: Gio/GioUnix/GLib/GObject only.',
          },
          NO_UI_DIR,
          NO_STATUS,
          NO_MURAL,
        ],
      }],
    },
  },
  {
    // src/lib is pure: no gi:// or resource:// at all, no src/ui.
    files: ['src/lib/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['gi://*', 'resource://**'], message: 'src/lib must stay pure and node-testable.' }, NO_UI_DIR, NO_MURAL],
      }],
    },
  },
  {
    // src/prefs.ts wires only.
    files: ['src/prefs.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_MURAL] }],
    },
  },
  {
    // src/ui is loaded by the standalone prefs host, where resource:// modules do not exist.
    files: ['src/ui/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['resource://**'], message: 'src/ui must not import resource:// modules (the standalone prefs host cannot load them).' }],
      }],
    },
  },
);
