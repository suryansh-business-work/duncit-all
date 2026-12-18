import { describe, expect, it, vi } from 'vitest';
import { followMap, type GMap, type MapsApi, type PinFrame } from '../src';

const pane = document.createElement('div');
const map = { fitBounds: vi.fn() } as unknown as GMap;
const projection = { fromLatLngToDivPixel: ({ lat, lng }: { lat: number; lng: number }) => (lat === 99 ? null : { x: lng * 10, y: lat * 10 }) };

interface Layer {
  onAdd(): void;
  draw(): void;
  onRemove(): void;
  setMap: ReturnType<typeof vi.fn>;
}

/** Just enough of the Maps API for an overlay, which calls the layer back as Google's own does. */
function mapsWith(given: unknown, panes: unknown) {
  const layers: Layer[] = [];
  class OverlayView {
    constructor() {
      layers.push(this as unknown as Layer);
    }
    setMap = vi.fn();
    getProjection = () => given;
    getPanes = () => panes;
  }
  class LatLng {
    constructor(
      public lat: number,
      public lng: number
    ) {}
  }
  return { maps: { OverlayView, LatLng } as unknown as MapsApi, layers };
}

describe('followMap', () => {
  it('hands over the clickable pane and places a coordinate in it on each redraw', () => {
    const { maps, layers } = mapsWith(projection, { overlayMouseTarget: pane });
    const onFrame = vi.fn<(frame: PinFrame) => void>();
    followMap(maps, map, onFrame);
    const [layer] = layers;
    expect(layer.setMap).toHaveBeenCalledWith(map);
    layer.onAdd();
    layer.draw();
    layer.draw();
    expect(onFrame).toHaveBeenCalledTimes(2);
    const [frame] = onFrame.mock.calls[0];
    expect(frame.pane).toBe(pane);
    expect(frame.project({ lat: 2, lng: 3 })).toEqual({ x: 30, y: 20 });
    expect(frame.project({ lat: 99, lng: 0 })).toBeNull();
  });

  it.each([
    ['a projection', null, { overlayMouseTarget: pane }],
    ['panes', projection, null],
  ])('draws nothing before the map has %s', (_what, given, panes) => {
    const { maps, layers } = mapsWith(given, panes);
    const onFrame = vi.fn();
    followMap(maps, map, onFrame);
    layers[0].draw();
    expect(onFrame).not.toHaveBeenCalled();
  });

  it('comes off the map when the effect cleans up, and leaves the pins to React', () => {
    pane.innerHTML = '<button>pin</button>';
    const { maps, layers } = mapsWith(projection, { overlayMouseTarget: pane });
    followMap(maps, map, vi.fn())();
    expect(layers[0].setMap).toHaveBeenLastCalledWith(null);
    layers[0].onRemove();
    expect(pane.querySelector('button')).not.toBeNull();
  });
});
