import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const GI_UI = ['gi://Gtk', 'gi://Gtk?*', 'gi://Gdk', 'gi://Gdk?*', 'gi://Adw', 'gi://Adw?*'];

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
    // Gtk/Gdk/Adw only in src/ui/**, src/prefs.ts, src/dev/**; everything else is shell-side.
    files: ['src/**/*.ts'],
    ignores: ['src/ui/**', 'src/prefs.ts', 'src/dev/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: GI_UI, message: 'Gtk/Gdk/Adw are not available in the shell process; use them only in src/ui, src/prefs.ts, src/dev.' }],
      }],
    },
  },
  {
    // src/adapters runs in both the shell and the prefs process: Gio/GLib/GObject only.
    files: ['src/adapters/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['gi://*', '!gi://Gio', '!gi://GLib', '!gi://GObject', 'resource://**'], message: 'src/adapters is shared by the shell and prefs processes: Gio/GLib/GObject only.' }],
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
);
