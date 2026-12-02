import { darken, decomposeColor, emphasize, lighten, rgbToHex, type Palette } from '@mui/material/styles';
import type { MapStyle } from './googleMaps';

/** The map backgrounds a member can pick: tinted to the colour theme, Google's light map, or high contrast. */
export const MAP_LAYERS = ['theme', 'light', 'contrast'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

/** Places and transit stops are not pods: hidden on every layer, so the pins are what stands out. */
const QUIET: MapStyle[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

interface Paint {
  land: string;
  road: string;
  roadEdge: string;
  water: string;
  label: string;
  halo: string;
}

/**
 * Maps styles take an opaque #rrggbb only, while theme values may be rgb() after a
 * lighten/darken or translucent (text colours): each is flattened onto the land colour it is drawn over.
 */
function solid(colour: string, under: string): string {
  const top = decomposeColor(colour).values;
  const base = decomposeColor(under).values;
  const opacity = top.length > 3 ? Number(top[3]) : 1;
  const mixed = [0, 1, 2].map((i) => Math.round(Number(top[i]) * opacity + Number(base[i]) * (1 - opacity)));
  return rgbToHex(`rgb(${mixed.join(', ')})`);
}

const paint = (p: Paint): MapStyle[] => [
  { elementType: 'geometry', stylers: [{ color: solid(p.land, p.land) }] },
  { elementType: 'labels.text.fill', stylers: [{ color: solid(p.label, p.land) }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: solid(p.halo, p.land) }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: solid(p.road, p.land) }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: solid(p.roadEdge, p.land) }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: solid(p.water, p.land) }] },
  ...QUIET,
];

/**
 * The map's colours, all from the active theme's palette — no colour of its
 * own. "Theme" sits the map in the page (dark land in dark mode, the accent in
 * the water); "Contrast" draws roads and labels in the text colour on the page
 * background, for reading at a glance or in sunlight.
 */
export function mapStylesFor(layer: MapLayer, palette: Palette): MapStyle[] {
  const { background, text, primary } = palette;
  if (layer === 'light') return QUIET;
  if (layer === 'contrast') {
    return paint({
      land: background.default,
      road: text.primary,
      roadEdge: text.primary,
      water: primary.main,
      label: text.primary,
      halo: background.default,
    });
  }
  const dark = palette.mode === 'dark';
  return paint({
    land: background.default,
    road: background.paper,
    roadEdge: emphasize(background.paper, 0.12),
    water: dark ? darken(primary.main, 0.65) : lighten(primary.main, 0.8),
    label: text.secondary,
    halo: background.default,
  });
}
