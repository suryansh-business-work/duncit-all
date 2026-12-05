/**
 * The Google Maps loader and types this page draws with now live in
 * @duncit/location (shared with the Admin console's Real-Time Users map);
 * re-exported here so the page's modules keep their imports.
 */
export {
  loadGoogleMaps,
  resetGoogleMapsLoader,
  type GCircle,
  type GMap,
  type LatLngLiteral,
  type MapStyle,
  type MapsApi,
  type OverlayBase,
  type Projection,
} from '@duncit/location';
