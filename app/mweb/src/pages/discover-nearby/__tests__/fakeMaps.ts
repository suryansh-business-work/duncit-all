import { vi } from 'vitest';
import type { GMap, LatLngLiteral, MapsApi, MapStyle, OverlayBase, Projection } from '../googleMaps';

/** A latitude of 99 has no place on screen — how a test makes a pin unprojectable. */
export const OFF_SCREEN_LAT = 99;

/**
 * A stand-in for the Maps JavaScript API with the same shape the page uses.
 * Setting the overlay on a map runs onAdd + draw at once, as the real API does
 * on its first frame; the projection puts (lat, lng) at (lng*10, lat*10).
 */
export function fakeMaps(opts: { geocode?: () => Promise<{ results: { geometry: { location: { lat(): number; lng(): number } } }[] }> } = {}) {
  const maps: FakeMap[] = [];
  const circles: FakeCircle[] = [];
  const overlays: FakeOverlay[] = [];
  const geocode = vi.fn(opts.geocode ?? (() => Promise.resolve({ results: [] })));

  class FakeMap implements GMap {
    styles: MapStyle[] | undefined;
    fits: { bounds: unknown; padding?: number }[] = [];
    constructor(
      public element: HTMLElement,
      public options: Record<string, unknown>,
    ) {
      maps.push(this);
    }
    setOptions(options: { styles?: MapStyle[] }) {
      this.styles = options.styles;
    }
    setCenter = vi.fn();
    fitBounds(bounds: unknown, padding?: number) {
      this.fits.push({ bounds, padding });
    }
  }

  class FakeCircle {
    map: GMap | null;
    constructor(public options: Record<string, unknown>) {
      this.map = options.map as GMap;
      circles.push(this);
    }
    getBounds() {
      return { around: this.options.center, metres: this.options.radius };
    }
    setMap(map: GMap | null) {
      this.map = map;
    }
  }

  class FakeLatLng {
    constructor(
      public lat: number,
      public lng: number,
    ) {}
  }

  abstract class FakeOverlay implements OverlayBase {
    map: GMap | null = null;
    pane: HTMLElement | null = document.body.appendChild(document.createElement('div'));
    projection: Projection | null = {
      fromLatLngToDivPixel: (point) => {
        const { lat, lng } = point as LatLngLiteral;
        return lat === OFF_SCREEN_LAT ? null : { x: lng * 10, y: lat * 10 };
      },
    };
    constructor() {
      overlays.push(this);
    }
    abstract onAdd(): void;
    abstract draw(): void;
    abstract onRemove(): void;
    setMap(map: GMap | null) {
      this.map = map;
      if (map) {
        this.onAdd();
        this.draw();
      } else {
        this.onRemove();
      }
    }
    getProjection() {
      return this.projection;
    }
    getPanes() {
      return this.pane ? { overlayMouseTarget: this.pane } : null;
    }
  }

  class FakeGeocoder {
    geocode = geocode;
  }

  const api: MapsApi = {
    Map: FakeMap,
    Circle: FakeCircle,
    LatLng: FakeLatLng,
    OverlayView: FakeOverlay,
    Geocoder: FakeGeocoder,
  };
  return { api, maps, circles, overlays, geocode };
}
