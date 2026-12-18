import type { GMap, LatLngLiteral, MapsApi } from './googleMapsJs';

/** Where pins go and how a coordinate lands on screen, for the current pan and zoom. */
export interface PinFrame {
  pane: HTMLElement;
  project: (point: LatLngLiteral) => { x: number; y: number } | null;
}

const nothing = () => undefined;

/**
 * Keep React in step with the map: on every redraw `onFrame` gets the pane to
 * portal pins into and the projection that places them, so a pin is an ordinary
 * React button (focusable, labelled, themed). Returns what an effect returns: a
 * function that takes the layer off the map.
 */
export function followMap(maps: MapsApi, map: GMap, onFrame: (frame: PinFrame) => void): () => void {
  class Follower extends maps.OverlayView {
    // React mounts and unmounts the pins itself.
    readonly onAdd = nothing;
    readonly onRemove = nothing;

    readonly draw = () => {
      const [pane, projection] = [this.getPanes()?.overlayMouseTarget, this.getProjection()];
      if (pane && projection) onFrame({ pane, project: ({ lat, lng }) => projection.fromLatLngToDivPixel(new maps.LatLng(lat, lng)) });
    };
  }
  const follower = new Follower();
  follower.setMap(map);
  return () => follower.setMap(null);
}
