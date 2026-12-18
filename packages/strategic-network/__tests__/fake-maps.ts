import { vi } from 'vitest';
import type { GMap, MapsApi } from '@duncit/location';

/** A latitude of 89 has no place on screen: how a test makes a pin unprojectable. */
export const OFF_SCREEN_LAT = 89;

/** A stand-in for the Maps API. Adding the overlay draws at once, as the real one does on its first frame; (lat, lng) lands at (lng*1000, lat*1000). */
export function fakeMaps() {
  const fits: Array<{ bounds: unknown; padding?: number }> = [];
  const made: Array<Record<string, unknown>> = [];
  const circles: Array<{ options: Record<string, unknown>; map: GMap | null }> = [];
  const overlays: Array<{ map: GMap | null }> = [];
  const pane = document.body.appendChild(document.createElement('div'));

  class FakeMap {
    constructor(_element: HTMLElement, options: Record<string, unknown>) {
      made.push(options);
    }
    setOptions = vi.fn();
    setCenter = vi.fn();
    fitBounds(bounds: unknown, padding?: number) {
      fits.push({ bounds, padding });
    }
  }
  class FakeCircle {
    map: GMap | null;
    constructor(public options: Record<string, unknown>) {
      this.map = options.map as GMap;
      circles.push(this);
    }
    getBounds = () => null;
    setMap(map: GMap | null) {
      this.map = map;
    }
  }
  class FakeLatLng {
    constructor(
      public lat: number,
      public lng: number
    ) {}
  }
  class FakeOverlay {
    map: GMap | null = null;
    constructor() {
      overlays.push(this);
    }
    onAdd() {}
    draw() {}
    onRemove() {}
    setMap(map: GMap | null) {
      this.map = map;
      if (map) this.draw();
    }
    getPanes = () => ({ overlayMouseTarget: pane });
    getProjection = () => ({ fromLatLngToDivPixel: ({ lat, lng }: FakeLatLng) => (lat === OFF_SCREEN_LAT ? null : { x: lng * 1000, y: lat * 1000 }) });
  }
  const api = { Map: FakeMap, Circle: FakeCircle, LatLng: FakeLatLng, OverlayView: FakeOverlay, Geocoder: class {} } as unknown as MapsApi;
  return { api, fits, made, circles, overlays, pane };
}
