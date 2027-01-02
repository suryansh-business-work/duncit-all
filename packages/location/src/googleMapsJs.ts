/**
 * Loading the Google Maps JavaScript API once per page, and the slice of it
 * Duncit draws with — typed here so no surface needs `@types/google.maps`.
 * The key is the one the Tech portal serves at runtime
 * (`useGoogleMapsApiKey`), never a build-time value.
 *
 * Used by mWeb's Discover Nearby map and the Admin console's Real-Time Users
 * map.
 */
export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface MapStyle {
  elementType?: string;
  featureType?: string;
  stylers: Record<string, string | number>[];
}

export interface GMap {
  setOptions(options: { styles?: MapStyle[] }): void;
  setCenter(centre: LatLngLiteral): void;
  fitBounds(bounds: unknown, padding?: number): void;
}

export interface GCircle {
  getBounds(): unknown;
  setMap(map: GMap | null): void;
}

export interface Projection {
  fromLatLngToDivPixel(point: unknown): { x: number; y: number } | null;
}

/** The overlay base class pins are drawn through (one layer, React-rendered pins). */
export interface OverlayBase {
  setMap(map: GMap | null): void;
  getProjection(): Projection | null;
  getPanes(): { overlayMouseTarget: HTMLElement } | null;
}

export interface MapsApi {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GMap;
  Circle: new (options: Record<string, unknown>) => GCircle;
  LatLng: new (lat: number, lng: number) => unknown;
  OverlayView: (abstract new () => OverlayBase) & {
    /** Keeps an element's taps and drags from reaching the map, which would otherwise swallow a tap. */
    preventMapHitsAndGesturesFrom?: (element: Element) => void;
  };
  Geocoder: new () => {
    geocode(request: { address: string }): Promise<{ results: { geometry: { location: { lat(): number; lng(): number } } }[] }>;
  };
}

interface MapsWindow {
  google?: { maps?: MapsApi };
  __duncitGoogleMaps?: () => void;
}

const CALLBACK = '__duncitGoogleMaps';
let loading: Promise<MapsApi> | null = null;

/**
 * Load the Maps script once per page life. A failed load is forgotten, so
 * "Try again" fetches it afresh instead of replaying the failure.
 */
export function loadGoogleMaps(apiKey: string): Promise<MapsApi> {
  const win = globalThis as unknown as MapsWindow;
  const ready = win.google?.maps;
  if (ready) return Promise.resolve(ready);
  if (!apiKey) return Promise.reject(new Error('MAPS_KEY_MISSING'));
  loading ??= new Promise<MapsApi>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error('MAPS_SCRIPT_FAILED'));
    };
    win[CALLBACK] = () => {
      const maps = win.google?.maps;
      if (maps) resolve(maps);
      else fail();
    };
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&callback=${CALLBACK}`;
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

/** Test seam: forget a finished or pending load. */
export function resetGoogleMapsLoader(): void {
  loading = null;
}
