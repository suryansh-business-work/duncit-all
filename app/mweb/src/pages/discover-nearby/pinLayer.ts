import type { LatLngLiteral, MapsApi, OverlayBase } from './googleMaps';

/** Where the pins go and how a coordinate lands on screen, for the current pan and zoom. */
export interface PinFrame {
  pane: HTMLElement;
  project: (point: LatLngLiteral) => { x: number; y: number } | null;
}

/**
 * One overlay for every pin: on each map redraw it hands React the pane to
 * portal the pins into and a projection to place them, so the pins stay
 * ordinary React buttons (focusable, labelled, themed) instead of canvas marks.
 */
export function createPinLayer(maps: MapsApi, onDraw: (frame: PinFrame) => void): OverlayBase {
  class PinLayer extends maps.OverlayView {
    onAdd(): void {
      // Nothing to build: React renders the pins into the pane draw() hands over.
    }

    draw(): void {
      const projection = this.getProjection();
      const panes = this.getPanes();
      if (!projection || !panes) return;
      onDraw({
        pane: panes.overlayMouseTarget,
        project: (point) => projection.fromLatLngToDivPixel(new maps.LatLng(point.lat, point.lng)),
      });
    }

    onRemove(): void {
      // The pins unmount with the page; nothing of the layer's own to tear down.
    }
  }
  return new PinLayer();
}
