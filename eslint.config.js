import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Flat config replaces (does not merge) a rule's options per file, so each block below lists every
// restriction for the files it covers.
const GI_UI = ['gi://Gtk', 'gi://Gtk?*', 'gi://Gdk', 'gi://Gdk?*', 'gi://Adw', 'gi://Adw?*'];
const GI_UI_MSG = 'Gtk/Gdk/Adw are not available in the shell process; use them only in src/ui, src/prefs.ts, src/dev.';
const NO_GI_UI = { group: GI_UI, message: GI_UI_MSG };
const NO_UI_DIR = { regex: '^(\\.\\.?/)+ui(/|$)', message: 'src/ui is prefs-only (Gtk/Adw); shell-side code must not import it.' };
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
    // Shell-side files: no Gtk/Gdk/Adw, static or dynamic.
    files: ['src/**/*.ts'],
    ignores: ['src/ui/**', 'src/prefs.ts', 'src/dev/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_GI_UI] }],
      'no-restricted-syntax': ['error', NO_DYNAMIC_GI_UI],
    },
  },
  {
    // Shell entry and runtime: additionally no src/ui.
    files: ['src/extension.ts', 'src/runtime/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_GI_UI, NO_UI_DIR] }],
    },
  },
  {
    // src/adapters runs in both the shell and the prefs process: Gio/GLib/GObject only, no src/ui.
    files: ['src/adapters/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['gi://*', '!gi://Gio', '!gi://Gio?*', '!gi://GLib', '!gi://GLib?*', '!gi://GObject', '!gi://GObject?*', 'resource://**'],
            message: 'src/adapters is shared by the shell and prefs processes: Gio/GLib/GObject only.',
          },
          NO_UI_DIR,
        ],
      }],
    },
  },
  {
    // src/lib is pure: no gi:// or resource:// at all.
    files: ['src/lib/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['gi://*', 'resource://**'], message: 'src/lib must stay pure and node-testable.' }],
      }],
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
