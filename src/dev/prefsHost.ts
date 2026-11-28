// Standalone gjs host for the preferences page: runs src/ui/page.ts in an Adw.PreferencesWindow
// without installing the extension. Settings use an in-memory backend over the schema compiled
// into dist/schemas, so nothing is written to dconf. Run via `npm run prefs:host`.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { buildPage } from '../ui/page.js';

// GJS sets import.meta.url on ES modules; lib ES2022 does not declare it.
declare global {
  interface ImportMeta {
    url: string;
  }
}

const SCHEMA_ID = 'org.gnome.shell.extensions.user-theme-sync';

const [hostFile] = GLib.filename_from_uri(import.meta.url);
const schemaDir = GLib.build_filenamev([GLib.path_get_dirname(hostFile), '..', 'dist', 'schemas']);
const source = Gio.SettingsSchemaSource.new_from_directory(
  schemaDir,
  Gio.SettingsSchemaSource.get_default(),
  false,
);
const schema = source.lookup(SCHEMA_ID, false);
if (!schema) throw new Error(`schema ${SCHEMA_ID} not found in ${schemaDir}; run npm run build`);
const settings = new Gio.Settings({ settings_schema: schema, backend: Gio.memory_settings_backend_new() });

const app = new Adw.Application({ flags: Gio.ApplicationFlags.NON_UNIQUE });
app.connect('activate', () => {
  const window = new Adw.PreferencesWindow({ application: app, title: 'User Theme Sync (prefs host)' });
  window.add(buildPage(settings, { list: () => [] }, {
    snapshot: () => ({ mode: 'light', userThemesEnabled: true, libadwaitaConflict: null }),
    subscribe: () => {},
    enableUserThemes: () => {},
    openMural: () => {},
  }));
  window.present();
});
app.run([]);
