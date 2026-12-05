import { describe, expect, it, vi } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { mapStylesFor } from '../mapStyles';
import { createPinLayer } from '../pinLayer';
import { fakeMaps } from './fakeMaps';

// Loading the Maps script is tested with the loader in @duncit/location.

describe('mapStylesFor', () => {
  const dark = createTheme({ palette: { mode: 'dark' } }).palette;
  const light = createTheme({ palette: { mode: 'light' } }).palette;
  const colourOf = (styles: ReturnType<typeof mapStylesFor>, featureType: string | undefined, elementType: string) =>
    styles.find((s) => s.featureType === featureType && s.elementType === elementType)?.stylers[0].color;

  it('paints the theme layer from the palette, as #rrggbb, with places and transit hidden', () => {
    const styles = mapStylesFor('theme', dark);
    expect(colourOf(styles, undefined, 'geometry')).toBe(dark.background.default);
    expect(colourOf(styles, 'road', 'geometry.fill')).toBe(dark.background.paper);
    for (const style of styles) {
      const colour = style.stylers[0].color;
      if (colour !== undefined) expect(colour).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(styles.filter((s) => s.stylers[0].visibility === 'off').map((s) => s.featureType)).toEqual(['poi', 'transit']);
  });

  it('tints the water dark in dark mode and pale in light mode', () => {
    const darkWater = colourOf(mapStylesFor('theme', dark), 'water', 'geometry');
    const lightWater = colourOf(mapStylesFor('theme', light), 'water', 'geometry');
    expect(darkWater).not.toBe(lightWater);
    expect(parseInt(String(darkWater).slice(1, 3), 16)).toBeLessThan(parseInt(String(lightWater).slice(1, 3), 16));
  });

  it("keeps Google's own light map, only quietened, for the light layer", () => {
    expect(mapStylesFor('light', dark)).toEqual([
      { featureType: 'poi', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    ]);
  });

  it('draws roads and labels in the text colour for the contrast layer, flattening a translucent one onto the land', () => {
    // MUI's light text is rgba(0, 0, 0, 0.87): over white land that is #212121, never an 8-digit hex the map refuses.
    const styles = mapStylesFor('contrast', light);
    expect(colourOf(styles, 'road', 'geometry.fill')).toBe('#212121');
    expect(colourOf(styles, undefined, 'labels.text.fill')).toBe('#212121');
    expect(colourOf(styles, 'water', 'geometry')).toBe(light.primary.main);
  });
});

describe('createPinLayer', () => {
  it('hands over the pin pane and a projection on every draw', () => {
    const { api, overlays } = fakeMaps();
    const onDraw = vi.fn();
    const layer = createPinLayer(api, onDraw);
    layer.setMap(new api.Map(document.createElement('div'), {}));
    expect(onDraw).toHaveBeenCalledTimes(1);
    const frame = onDraw.mock.calls[0][0];
    expect(frame.pane).toBe(overlays[0].pane);
    expect(frame.project({ lat: 2, lng: 3 })).toEqual({ x: 30, y: 20 });
    layer.setMap(null);
    expect(onDraw).toHaveBeenCalledTimes(1);
  });

  it('skips a draw before the map has a projection or panes', () => {
    const { api, overlays } = fakeMaps();
    const onDraw = vi.fn();
    const layer = createPinLayer(api, onDraw);
    overlays[0].projection = null;
    layer.setMap(new api.Map(document.createElement('div'), {}));
    overlays[0].projection = { fromLatLngToDivPixel: () => ({ x: 0, y: 0 }) };
    overlays[0].pane = null;
    layer.setMap(new api.Map(document.createElement('div'), {}));
    expect(onDraw).not.toHaveBeenCalled();
  });
});
