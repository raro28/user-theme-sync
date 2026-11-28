import type { Catalog, TargetId, ThemeInfo } from '../lib/catalog.js';

const THEMES: Record<TargetId, ThemeInfo[]> = {
  gtk: [
    { id: 'Adwaita', name: 'Adwaita' },
    { id: 'Adwaita-dark', name: 'Adwaita-dark' },
    { id: 'adw-gtk3', name: 'Adw-gtk3' },
    { id: 'adw-gtk3-dark', name: 'Adw-gtk3-dark' },
    { id: 'Orchis', name: 'Orchis', libadwaita: true },
    { id: 'Orchis-Dark', name: 'Orchis-Dark', libadwaita: true },
    { id: 'Colloid', name: 'Colloid', libadwaita: true },
    { id: 'Colloid-Dark', name: 'Colloid-Dark', libadwaita: true },
    { id: 'Colloid-Dark-Compact', name: 'Colloid-Dark-Compact', libadwaita: true },
    { id: 'HighContrast', name: 'HighContrast' },
  ],
  icons: [
    { id: 'Adwaita', name: 'Adwaita' },
    { id: 'Papirus', name: 'Papirus' },
    { id: 'Papirus-Dark', name: 'Papirus-Dark' },
    { id: 'Papirus-Light', name: 'Papirus-Light' },
  ],
  cursor: [
    { id: 'Adwaita', name: 'Adwaita' },
    { id: 'Bibata-Modern-Classic', name: 'Bibata-Modern-Classic' },
    { id: 'Bibata-Modern-Ice', name: 'Bibata-Modern-Ice' },
  ],
  shell: [
    { id: '', name: 'Default' },
    { id: 'Orchis', name: 'Orchis' },
    { id: 'Colloid', name: 'Colloid' },
  ],
};

export const fakeCatalog: Catalog = { list: (target) => THEMES[target] };
