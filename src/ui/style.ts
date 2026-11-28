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
