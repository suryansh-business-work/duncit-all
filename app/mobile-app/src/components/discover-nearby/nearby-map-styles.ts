/** The map backgrounds a member can pick: tinted to the colour theme, Google's light map, or high contrast. */
export const MAP_LAYERS = ['theme', 'light', 'contrast'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

export interface MapStyle {
  elementType?: string;
  featureType?: string;
  stylers: Record<string, string | number>[];
}

/** The theme colours the map is painted from (useThemeColors). */
export interface MapPalette {
  background: string;
  surface: string;
  color: string;
  muted: string;
  primary: string;
  borderColor: string;
}

type Rgba = readonly [number, number, number, number];

const HEX_LENGTHS = new Set([3, 6, 8]);

/** Three finite channels and an alpha, or null. */
function rgbaOf(channels: readonly number[], alpha: number): Rgba | null {
  // A missing channel reads as NaN, so it fails the finite check like a bad one.
  const [r, g, b] = [0, 1, 2].map((i) => Number(channels[i]));
  return [r, g, b, alpha].every(Number.isFinite) ? [Number(r), Number(g), Number(b), alpha] : null;
}

/** `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` or `rgba()`; anything else reads as opaque black. */
function parse(colour: string): Rgba {
  const value = colour.trim();
  if (value.startsWith('#') && HEX_LENGTHS.has(value.length - 1)) {
    const body = value.slice(1);
    const full = body.length === 3 ? [...body].map((c) => c + c).join('') : body;
    const channel = (at: number) => Number.parseInt(full.slice(at, at + 2), 16);
    const hex = rgbaOf(
      [channel(0), channel(2), channel(4)],
      full.length === 8 ? channel(6) / 255 : 1,
    );
    if (hex) return hex;
  }
  const open = value.indexOf('(');
  if (value.toLowerCase().startsWith('rgb') && open > 0 && value.endsWith(')')) {
    const parts = value
      .slice(open + 1, -1)
      .split(',')
      .map((p) => Number.parseFloat(p));
    const fn = rgbaOf(parts, parts[3] ?? 1);
    if (fn) return fn;
  }
  return [0, 0, 0, 1];
}

const toHex = (channels: readonly number[]) =>
  `#${channels.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/**
 * Maps styles take an opaque #rrggbb only, while theme colours may be
 * translucent: `colour` drawn over `under`, flattened. `weight` lays only that
 * share of the colour on top (the accent tint in the water).
 */
export function solid(colour: string, under: string, weight = 1): string {
  const [r, g, b, a] = parse(colour);
  const [br, bg, bb] = parse(under);
  const share = a * weight;
  const mix = (top: number, below: number) => top * share + below * (1 - share);
  return toHex([mix(r, br), mix(g, bg), mix(b, bb)]);
}

/** Places and transit stops are not pods: hidden on every layer, so the pins are what stands out. */
const QUIET: MapStyle[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

/**
 * The map's colours, all from the active theme — no colour of its own. The
 * same rules as mWeb's mapStyles: "Theme" sits the map in the screen (the page
 * ground for land, the accent tinting the water), "Contrast" draws roads and
 * labels in the text colour. mWeb twin: pages/discover-nearby/mapStyles.ts.
 */
export function mapStylesFor(layer: MapLayer, p: MapPalette): MapStyle[] {
  if (layer === 'light') return QUIET;
  const land = solid(p.background, p.background);
  const paint = (road: string, roadEdge: string, water: string, label: string): MapStyle[] => [
    { elementType: 'geometry', stylers: [{ color: land }] },
    { elementType: 'labels.text.fill', stylers: [{ color: label }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: land }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: road }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: roadEdge }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: water }] },
    ...QUIET,
  ];
  if (layer === 'contrast') {
    const ink = solid(p.color, land);
    return paint(ink, ink, solid(p.primary, land), ink);
  }
  return paint(
    solid(p.surface, land),
    solid(p.borderColor, land),
    solid(p.primary, land, 0.3),
    solid(p.muted, land),
  );
}
