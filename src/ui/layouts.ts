import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk?version=4.0';
import { libadwaitaGroup } from './libadwaita.js';
import type { ModeView } from './modeView.js';
import { nightLightGroup } from './nightLight.js';
import { buildPage, newModeView, userThemesBanner, type PageDeps } from './page.js';
import { modeSwitcherGroup, modeToggle, perModeGroups } from './perMode.js';
import { installStyle } from './style.js';
import { wallpaperGroup } from './wallpaper.js';

// Layout variants of the preferences window, for the dev host (mock phase: one is kept, the
// others are removed). Each composes the same group builders as `buildPage`. Handlers connected
// here live in their own functions and look up ancestors when they run (see "Prefs window
// lifetime": a handler must not close over a scope that holds an ancestor of its widget).

export const LAYOUTS = ['current', 'a', 'b', 'c'] as const;
export type LayoutName = (typeof LAYOUTS)[number];

export const LAYOUT_TITLE: Record<LayoutName, string> = {
  current: 'Current: one page',
  a: 'A: Style and Wallpaper pages',
  b: 'B: Two columns',
  c: 'C: Sidebar',
};

export interface LayoutView {
  /** Window content: header bar(s) and pages. */
  content: Gtk.Widget;
  /** The header bar a host adds its own buttons to. */
  header: Adw.HeaderBar;
  /** Default window size: everything visible without scrolling. */
  width: number;
  height: number;
}

/** Window content for `name`. Handlers on long-lived objects go into `d.signals` / `d.status`. */
export function buildLayout(name: LayoutName, d: PageDeps): LayoutView {
  installStyle();
  switch (name) {
    case 'current': return currentLayout(d);
    case 'a': return pagesLayout(d);
    case 'b': return columnsLayout(d);
    case 'c': return sidebarLayout(d);
  }
}

function withHeader(content: Gtk.Widget, header: Adw.HeaderBar, ...bars: Gtk.Widget[]): Adw.ToolbarView {
  const toolbar = new Adw.ToolbarView({ content });
  toolbar.add_top_bar(header);
  for (const bar of bars) toolbar.add_top_bar(bar);
  return toolbar;
}

function page(groups: Adw.PreferencesGroup[], params: Partial<Adw.PreferencesPage.ConstructorProps> = {}): Adw.PreferencesPage {
  const p = new Adw.PreferencesPage(params);
  for (const g of groups) p.add(g);
  return p;
}

/** Today's single page (`buildPage`). */
function currentLayout(d: PageDeps): LayoutView {
  const header = new Adw.HeaderBar();
  const content = withHeader(buildPage(d.settings, d.catalog, d.status, d.libadwaitaEnabled, d.nightLight, d.signals), header);
  return { content, header, width: 640, height: 820 };
}

/** The Style page of A: Night Light, Light/Dark, Themes, libadwaita apps. */
export function stylePage(d: PageDeps, view: ModeView): Adw.PreferencesPage {
  const p = page([
    nightLightGroup(d.settings, d.nightLight, d.status, d.signals),
    modeSwitcherGroup(d.status, view),
    ...perModeGroups(d.settings, d.catalog, view, d.signals),
    libadwaitaGroup(d.settings, d.catalog, d.status, d.libadwaitaEnabled, view, d.signals),
  ], { name: 'style', title: 'Style', icon_name: 'preferences-desktop-appearance-symbolic' });
  p.banner = userThemesBanner(d);
  return p;
}

/** The Wallpaper page of A: its own Light/Dark toggle on the same `view`. */
export function wallpaperPage(d: PageDeps, view: ModeView): Adw.PreferencesPage {
  return page([modeSwitcherGroup(d.status, view), wallpaperGroup(d.status, view)],
    { name: 'wallpaper', title: 'Wallpaper', icon_name: 'preferences-desktop-wallpaper-symbolic' });
}

/**
 * A: two pages switched in the header bar, as `Adw.PreferencesWindow` shows the pages added to
 * it (`window.add(stylePage(...)); window.add(wallpaperPage(...))` in src/prefs.ts).
 */
function pagesLayout(d: PageDeps): LayoutView {
  const view = newModeView(d.status);
  const stack = new Adw.ViewStack();
  for (const p of [stylePage(d, view), wallpaperPage(d, view)]) stack.add_titled_with_icon(p, p.name, p.title, p.icon_name ?? '');
  const header = new Adw.HeaderBar({ title_widget: new Adw.ViewSwitcher({ stack, policy: Adw.ViewSwitcherPolicy.WIDE }) });
  return { content: withHeader(stack, header), header, width: 680, height: 860 };
}

const COLUMN_WIDTH = 600; // Adw.PreferencesPage's clamp
const COLUMNS_MIN = 860; // narrower than this (in sp): one column

/**
 * B: one Light/Dark toggle in the header bar; Night Light, Themes and libadwaita apps on the
 * left, Wallpaper on the right; one column, as today, below COLUMNS_MIN.
 */
function columnsLayout(d: PageDeps): LayoutView {
  const view = newModeView(d.status);
  const columns = new Gtk.Box({ spacing: 24, homogeneous: true, margin_top: 24, margin_bottom: 24, margin_start: 24, margin_end: 24 });
  columns.append(column([
    nightLightGroup(d.settings, d.nightLight, d.status, d.signals),
    ...perModeGroups(d.settings, d.catalog, view, d.signals),
    libadwaitaGroup(d.settings, d.catalog, d.status, d.libadwaitaEnabled, view, d.signals),
  ]));
  columns.append(column([wallpaperGroup(d.status, view)]));
  const scroller = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER, child: columns });
  const header = new Adw.HeaderBar({ title_widget: modeToggle(d.status, view) });
  const bin = new Adw.BreakpointBin({ child: withHeader(scroller, header, userThemesBanner(d)), width_request: 360, height_request: 294 });
  const narrow = new Adw.Breakpoint({ condition: Adw.BreakpointCondition.parse(`max-width: ${COLUMNS_MIN}sp`) });
  narrow.add_setter(columns, 'orientation', Gtk.Orientation.VERTICAL);
  narrow.add_setter(columns, 'homogeneous', false);
  narrow.add_setter(columns, 'margin-start', 12);
  narrow.add_setter(columns, 'margin-end', 12);
  bin.add_breakpoint(narrow);
  return { content: bin, header, width: 1160, height: 800 };
}

/** Groups stacked as in an Adw.PreferencesPage, clamped to its width. */
function column(groups: Adw.PreferencesGroup[]): Adw.Clamp {
  const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 24 });
  for (const g of groups) box.append(g);
  return new Adw.Clamp({ maximum_size: COLUMN_WIDTH, child: box, valign: Gtk.Align.START });
}

const SIDEBAR_MIN = 640; // narrower than this (in sp): sidebar and content as navigation pages

/**
 * C: a sidebar (Night Light, Themes, libadwaita apps, Wallpaper) and the picked page; the pages
 * that depend on the mode start with a Light/Dark toggle, all on the same `view`. Below
 * SIDEBAR_MIN the sidebar becomes a page and the content is pushed onto it.
 */
function sidebarLayout(d: PageDeps): LayoutView {
  const view = newModeView(d.status);
  const stack = new Adw.ViewStack();
  const themes = page([modeSwitcherGroup(d.status, view), ...perModeGroups(d.settings, d.catalog, view, d.signals)]);
  themes.banner = userThemesBanner(d);
  const pages: [string, string, string, Adw.PreferencesPage][] = [
    ['night-light', 'Night Light', 'night-light-symbolic', page([nightLightGroup(d.settings, d.nightLight, d.status, d.signals)])],
    ['themes', 'Themes', 'preferences-desktop-appearance-symbolic', themes],
    ['libadwaita', 'libadwaita Apps', 'preferences-desktop-apps-symbolic',
      page([modeSwitcherGroup(d.status, view), libadwaitaGroup(d.settings, d.catalog, d.status, d.libadwaitaEnabled, view, d.signals)])],
    ['wallpaper', 'Wallpaper', 'preferences-desktop-wallpaper-symbolic', page([modeSwitcherGroup(d.status, view), wallpaperGroup(d.status, view)])],
  ];
  for (const [name, title, icon, p] of pages) stack.add_titled_with_icon(p, name, title, icon);
  contentTitleFollows(stack);

  const sidebar = new Adw.ViewSwitcherSidebar({ stack });
  showContentOnActivate(sidebar);
  const header = new Adw.HeaderBar();
  const split = new Adw.NavigationSplitView({
    sidebar: new Adw.NavigationPage({ title: 'User Theme Sync', tag: 'sidebar', child: withHeader(sidebar, new Adw.HeaderBar()) }),
    content: new Adw.NavigationPage({ title: pages[0][1], tag: 'content', child: withHeader(stack, header) }),
  });
  const bin = new Adw.BreakpointBin({ child: split, width_request: 360, height_request: 294 });
  const narrow = new Adw.Breakpoint({ condition: Adw.BreakpointCondition.parse(`max-width: ${SIDEBAR_MIN}sp`) });
  narrow.add_setter(split, 'collapsed', true);
  narrow.add_setter(sidebar, 'mode', Adw.SidebarMode.PAGE);
  bin.add_breakpoint(narrow);
  return { content: bin, header, width: 960, height: 640 };
}

/** The content page's title (its header bar and back button) is the visible page's. */
function contentTitleFollows(stack: Adw.ViewStack): void {
  stack.connect('notify::visible-child', (s: Adw.ViewStack) => {
    const nav = s.get_ancestor(Adw.NavigationPage.$gtype) as Adw.NavigationPage | null;
    const child = s.visible_child;
    if (nav && child) nav.title = s.get_page(child).title ?? '';
  });
}

/** Collapsed: activating an item pushes the content page. */
function showContentOnActivate(sidebar: Adw.ViewSwitcherSidebar): void {
  sidebar.connect('activated', (s: Adw.ViewSwitcherSidebar) => {
    const split = s.get_ancestor(Adw.NavigationSplitView.$gtype) as Adw.NavigationSplitView | null;
    if (split) split.show_content = true;
  });
}
