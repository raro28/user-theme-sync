import Gdk from 'gi://Gdk?version=4.0';
import Gtk from 'gi://Gtk?version=4.0';

const CSS = `
.uts-badge {
  padding: 0 6px;
  border-radius: 999px;
  font-size: smaller;
  font-weight: bold;
  background: alpha(var(--accent-bg-color), 0.2);
  color: var(--accent-color);
}
.uts-arrangement { padding: 18px 0 6px 0; }
.uts-monitor {
  border-radius: 6px;
  border: 3px solid alpha(currentColor, 0.55);
}
.uts-monitor.light { background: linear-gradient(160deg, #a5d8ff 0%, #ffe8a3 100%); }
.uts-monitor.dark { background: linear-gradient(160deg, #1c2a4a 0%, #4a2a5e 100%); }
.uts-monitor label {
  margin: 6px;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.45);
  color: white;
  font-weight: bold;
}
`;

let installed = false;

/** Page CSS, installed once per display. */
export function installStyle(): void {
  if (installed) return;
  const display = Gdk.Display.get_default();
  if (!display) return;
  const provider = new Gtk.CssProvider();
  provider.load_from_string(CSS);
  Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
  installed = true;
}
