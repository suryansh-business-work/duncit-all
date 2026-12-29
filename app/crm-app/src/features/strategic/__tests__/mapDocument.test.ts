/**
 * @jest-environment node
 */
import { JSDOM } from 'jsdom';

import {
  fitScript,
  mapDocument,
  readMapMessage,
  selectScript,
  type MapDrawing,
  type MapMessage,
} from '../mapDocument';

/** The map's page, run in a real DOM against a stand-in for Google's library: what it draws and what it tells the app. */

const COLORS = {
  anchor: 'red',
  ring: 'white',
  types: { HOST: 'green', VENUE: 'blue', CREATOR: 'amber', COMMUNITY: 'purple' },
};
const CENTRE = { lat: 10, lng: 20 };
const pin = (id: string, lng: number, type: 'HOST' | 'VENUE' = 'VENUE', distance = '1 km') => ({
  id,
  type,
  name: `Partner ${id}`,
  lat: 10,
  lng,
  distance,
});
const DRAWING: MapDrawing = {
  centre: CENTRE,
  name: 'Clay </script> Studio',
  radiusKm: 5,
  bounds: { north: 11, south: 9, east: 21, west: 19 },
  pins: [pin('a', 21, 'HOST'), pin('b', 21.001), pin('c', 30, 'VENUE', '')],
  colors: COLORS,
};

interface Thing {
  options: Record<string, any>;
  on: boolean;
  click?: () => void;
}

/** Draws the page with a Google stand-in, one pixel to 0.01 of a degree at zoom 0. */
function openMap(drawing: MapDrawing, projected = true) {
  const messages: (MapMessage | null)[] = [];
  const markers: Thing[] = [];
  const lines: Thing[] = [];
  const circles: Thing[] = [];
  const fitted: unknown[][] = [];
  const opened: string[] = [];
  let idle = () => {};
  const dom = new JSDOM(mapDocument('k&1', drawing), {
    runScripts: 'dangerously',
    beforeParse(window) {
      Object.assign(window, {
        ReactNativeWebView: { postMessage: (raw: string) => messages.push(readMapMessage(raw)) },
      });
    },
  });
  const page = dom.window as unknown as Record<string, any> & { eval: (code: string) => void };
  const thing = (list: Thing[]) =>
    class {
      entry: Thing;
      constructor(options: Record<string, any>) {
        this.entry = { options, on: options.map !== undefined };
        list.push(this.entry);
      }
      setMap(map: unknown) {
        this.entry.on = map !== null;
      }
      addListener(_event: string, click: () => void) {
        this.entry.click = click;
      }
    };
  page.google = {
    maps: {
      LatLng: class {
        constructor(
          readonly lat: number,
          readonly lng: number,
        ) {}
      },
      Point: class {},
      SymbolPath: { CIRCLE: 0 },
      Marker: thing(markers),
      Polyline: thing(lines),
      Circle: thing(circles),
      LatLngBounds: class {
        points: number[] = [];
        extend(point: { lng: number }) {
          this.points.push(point.lng);
        }
      },
      InfoWindow: class {
        setContent(node: { textContent: string }) {
          opened.push(node.textContent);
        }
        open() {}
        close() {
          opened.push('closed');
        }
      },
      Map: class {
        fitBounds(box: { points?: number[] }, edge: number) {
          fitted.push([box.points ?? box, edge]);
        }
        addListener(_event: string, paint: () => void) {
          idle = paint;
        }
        getZoom() {
          return 0;
        }
        getProjection() {
          if (!projected) return null;
          return {
            fromLatLngToPoint: (at: { lat: number; lng: number }) => ({
              x: at.lng * 100,
              y: at.lat * 100,
            }),
          };
        }
      },
    },
  };
  const shown = (list: Thing[]) => list.filter((entry) => entry.on);
  return {
    page,
    messages,
    circles,
    fitted,
    opened,
    settle: () => idle(),
    markers: () => shown(markers),
    lines: () => shown(lines),
  };
}

describe('the map page', () => {
  it('loads Google’s library with the key, and a partner’s name cannot end the script', () => {
    const { page } = openMap(DRAWING);
    expect(page.document.querySelector('script[src]').getAttribute('src')).toBe(
      'https://maps.googleapis.com/maps/api/js?key=k%261&callback=draw',
    );
    expect(page.DATA.name).toBe('Clay </script> Studio');
  });

  it('opens on everything, with the radius, a line to each partner and crowded pins as one', () => {
    const map = openMap(DRAWING);
    map.page.draw();
    map.settle();
    expect(map.circles[0]?.options).toMatchObject({ radius: 5000, strokeColor: 'red' });
    expect(map.fitted).toEqual([[expect.objectContaining({ north: 11 }), 24]]);
    expect(map.lines().map((line) => line.options.strokeColor)).toEqual(['green', 'blue', 'blue']);
    const [crowd, alone, centre] = map.markers();
    expect(crowd?.options).toMatchObject({ title: 'Partner a, Partner b', label: { text: '2' } });
    expect(alone?.options).toMatchObject({ title: 'Partner c', label: undefined });
    expect(centre?.options).toMatchObject({ icon: { fillColor: 'red' }, clickable: false });

    crowd?.click?.();
    alone?.click?.();
    expect(map.messages).toEqual([
      { type: 'press', ids: ['a', 'b'] },
      { type: 'press', ids: ['c'] },
    ]);
  });

  it('fills the radius with the zone’s readiness shade when it has one, the outline staying the centre’s', () => {
    const plain = openMap(DRAWING);
    plain.page.draw();
    expect(plain.circles[0]?.options).toMatchObject({ fillColor: 'red', fillOpacity: 0.06 });
    const shaded = openMap({ ...DRAWING, colors: { ...COLORS, area: '#336633' } });
    shaded.page.draw();
    expect(shaded.circles[0]?.options).toMatchObject({
      strokeColor: 'red',
      fillColor: '#336633',
      fillOpacity: 0.22,
    });
  });

  it('draws the chosen partner apart from the pins beside it, with its name and distance', () => {
    const map = openMap(DRAWING);
    map.page.draw();
    map.page.eval(selectScript('b'));
    expect(map.markers().map((marker) => marker.options.title)).toEqual([
      'Partner b',
      'Partner a',
      'Partner c',
      'Clay </script> Studio',
    ]);
    expect(map.opened).toEqual(['closed', 'Partner b, 1 km']);
    expect(map.lines().map((line) => line.options.strokeWeight)).toEqual([1, 4, 1]);

    map.page.eval(selectScript('c'));
    expect(map.opened.at(-1)).toBe('Partner c');
    map.page.eval(selectScript(null));
    expect(map.opened.at(-1)).toBe('closed');
    // Pins drawn before are taken off, not left under the new ones.
    expect(map.markers()).toHaveLength(3);
  });

  it('zooms to the named partners, and back to everything', () => {
    const map = openMap(DRAWING);
    map.page.draw();
    map.page.eval(fitScript(['a', 'b']));
    map.page.eval(fitScript());
    expect(map.fitted.slice(1)).toEqual([
      [[21, 21.001], 48],
      [expect.objectContaining({ north: 11 }), 24],
    ]);
  });

  it('with no radius and nothing around, shows just the centre where it opened', () => {
    const map = openMap({ ...DRAWING, radiusKm: null, bounds: null, pins: [] });
    map.page.draw();
    map.settle();
    expect(map.circles).toEqual([]);
    expect(map.fitted).toEqual([]);
    expect(map.markers()).toHaveLength(1);
  });

  it('waits for the library: a pick made before it is drawn once the map is ready', () => {
    const map = openMap(DRAWING);
    map.page.eval(selectScript('c'));
    map.page.eval(fitScript(['a']));
    expect(map.fitted).toEqual([]);
    map.page.draw();
    map.settle();
    expect(map.opened).toEqual(['Partner c']);

    const early = openMap(DRAWING, false);
    early.page.draw();
    early.settle();
    expect(early.markers()).toEqual([]);
  });

  it('says so when the key is refused or the library does not load', () => {
    const map = openMap(DRAWING);
    map.page.gm_authFailure();
    map.page.document.querySelector('script[src]').dispatchEvent(new map.page.Event('error'));
    expect(map.messages).toEqual([{ type: 'failed' }, { type: 'failed' }]);
  });
});

describe('readMapMessage', () => {
  it('ignores what the page never sends', () => {
    expect(['{', 'null', '{"type":"other"}', '{"type":"press"}'].map(readMapMessage)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
