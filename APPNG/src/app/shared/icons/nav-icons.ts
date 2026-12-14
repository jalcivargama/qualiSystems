/** Trazos SVG 16×16 compartidos por sidebar y encabezados de catálogo. */
export const NAV_ICONS: Record<string, string> = {
  home: 'M2.5 7.2 8 2.6l5.5 4.6V13.5H10V9.2H6v4.3H2.5z',
  dashboard: 'M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z',
  explore: 'M8 2.5v11M8 4.5h5.2M8 11.5h5.2M3 4.5h2.2M3 11.5h2.2',
  architecture: 'M2 3h5.2v3.4H2zM8.8 9.6H14V13H8.8zM4.6 6.4v2.2h6.8V9.6',
  'architecture-diagram': 'M2.2 3.2h3.6v3.6H2.2zM10.2 9.2h3.6v3.6h-3.6zM5.8 5h2.6M8.4 5v2.8M8.4 7.8h1.8',
  search: 'M7.1 3.1a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4M10.2 10.2 13.4 13.4',
  catalogs: 'M3 2.5h8.2A1.8 1.8 0 0 1 13 4.3V13.5H5.2A2.2 2.2 0 0 0 3 15.7V2.5zM3 2.5v11',
  technology:
    'M6 6h4v4H6zM8 2.4v2.1M8 11.5v2.1M2.4 8h2.1M11.5 8h2.1M4.2 4.2l1.5 1.5M10.3 10.3l1.5 1.5M11.8 4.2 10.3 5.7M5.7 10.3 4.2 11.8',
  'dependency-type':
    'M4.8 3.2v9.6M4.8 4.4h5.2M4.8 11.6h5.2M11.2 4.4a1.2 1.2 0 1 0 .01 0M11.2 11.6a1.2 1.2 0 1 0 .01 0',
  people:
    'M6.2 6.4a2 2 0 1 0 0-4 2 2 0 0 0 0 4M2.4 13.4c.4-2.1 1.8-3.2 3.8-3.2s3.4 1.1 3.8 3.2M11.2 6.1a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2M11.2 8.3c1.5.2 2.6 1.1 3 2.8',
  users:
    'M5.5 6.3a2 2 0 1 0 0-4 2 2 0 0 0 0 4M2 13.4c.4-2.2 1.8-3.3 3.5-3.3s3.1 1.1 3.5 3.3M10.2 4h3.3M10.2 8h3.3M10.2 12h3.3',
  roles: 'M8 1.8 13.2 4v4.4c0 2.8-2.1 4.4-5.2 5.6C4.9 12.8 2.8 11.2 2.8 8.4V4z',
  areas: 'M2.8 13.6V3.2h6.2v10.4M9 13.6V6.4h4.2v7.2M4.4 5.6h2.2M4.4 8.2h2.2M10.4 8.6h1.4M2.8 13.6h10.4',
  components: 'M8 2.2 13.4 5 8 7.8 2.6 5zM2.6 5v6L8 13.8 13.4 11V5M8 7.8v6',
  /** Misma representación visual de grupos que en el Editor de Dependencias. */
  'component-groups': 'M2.8 2.6h10.4v4H2.8zM2.8 9.4h10.4v4H2.8zM5 4.6h.1M5 11.4h.1',
  systems: 'M2.8 2.6h10.4v4H2.8zM2.8 9.4h10.4v4H2.8zM5 4.6h.1M5 11.4h.1',
  apis: 'M6.2 3.1C4.8 3.5 4.2 4.3 4.2 5.4v1.3c0 .8-.5 1.3-1.3 1.5.8.2 1.3.7 1.3 1.5v1.3c0 1.1.6 1.9 2 2.3M9.8 3.1c1.4.4 2 1.2 2 2.3v1.3c0 .8.5 1.3 1.3 1.5-.8.2-1.3.7-1.3 1.5v1.3c0 1.1-.6 1.9-2 2.3',
  databases:
    'M3 4.3C3 3 5.2 2 8 2s5 1 5 2.3v7.4c0 1.3-2.2 2.3-5 2.3s-5-1-5-2.3zM3 4.3c0 1.3 2.2 2.3 5 2.3s5-1 5-2.3M3 8.1c0 1.3 2.2 2.2 5 2.2s5-.9 5-2.2',
  infrastructure: 'M8 2.2 14 6 8 9.8 2 6zM2.6 9.2 8 12.6l5.4-3.4M2.6 11.6 8 14.8l5.4-3.2',
  stack: 'M2.8 4.2h10.4M2.8 8h10.4M2.8 11.8h10.4',
  dependencies: 'M6.6 9.2 5.2 10.6a2.1 2.1 0 0 1-3-3L3.6 6.2M9.4 6.8 10.8 5.4a2.1 2.1 0 0 1 3 3L12.4 9.8M6 8h4',
  'dependency-editor':
    'M2.2 3.2h3.8v3.8H2.2zM10 9h3.8v3.8H10zM6 5.1h2.4M8.4 5.1v3.9M8.4 9h1.6M11.6 2.8l2.4 2.4M13.4 3.4v1.8h-1.8',
  flows: 'M2.4 4.6h8.2M10.6 4.6 8.4 2.6M10.6 4.6 8.4 6.6M13.6 11.4H5.4M5.4 11.4 7.6 9.4M5.4 11.4 7.6 13.4',
  deployments: 'M3 8.6h10v4.8H3zM8 2.6v5.2M5.8 5l2.2-2.2L10.2 5',
  owners: 'M6 6.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4M2.4 13.2c.5-2.2 2-3.4 3.6-3.4 1 0 1.9.4 2.6 1.2M9.6 11.2l1.4 1.4 2.8-3.1',
  collapse: 'M2.4 3h11.2v10H2.4zM6.2 3v10',
  expand: 'M2.4 3h11.2v10H2.4zM6.2 3v10M8.2 6.4 10.8 8 8.2 9.6',
  menu: 'M2.8 4h10.4M2.8 8h10.4M2.8 12h10.4',
  chevron: 'M3.8 6 8 10.2 12.2 6',
  close: 'M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8',
};

/** Iconos outline 16×16 para notificaciones toast (mismo trazo que el catálogo). */
export const TOAST_ICONS: Record<'success' | 'error' | 'warning' | 'info', string> = {
  success: 'M3.2 8.2 6.4 11.4 12.8 4.6',
  error: 'M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8',
  warning: 'M8 3.2 13.4 12.8H2.6L8 3.2zM8 7v2.4M8 11.2h.01',
  info: 'M8 2.8a5.2 5.2 0 1 0 .01 0M8 7.2v3.2M8 5.2h.01',
};

export function navIconPath(name: string): string {
  return NAV_ICONS[name] ?? '';
}
