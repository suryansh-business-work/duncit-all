import { buildNearbyMapHtml, parseMapMessage, type NearbyMapConfig } from '../nearby-map-html';
import { mapStylesFor, solid, type MapPalette } from '../nearby-map-styles';

const dark: MapPalette = {
  background: '#0f0b1a',
  surface: '#1c1530',
  color: '#ffffff',
  muted: 'rgba(255, 255, 255, 0.6)',
  primary: '#8b5cf6',
  borderColor: '#2e2648',
};
const colourOf = (
  styles: ReturnType<typeof mapStylesFor>,
  featureType: string | undefined,
  elementType: string,
) =>
  styles.find((s) => s.featureType === featureType && s.elementType === elementType)?.stylers[0]
    ?.color;

describe('solid', () => {
  it('keeps an opaque colour and expands the short form', () => {
    expect(solid('#8B5CF6', '#000000')).toBe('#8b5cf6');
    expect(solid('#fff', '#000000')).toBe('#ffffff');
  });

  it('flattens a translucent colour onto what it is drawn over, as #rrggbb', () => {
    expect(solid('rgba(0, 0, 0, 0.5)', '#ffffff')).toBe('#808080');
    expect(solid('#00000080', '#ffffff')).toBe('#7f7f7f');
    expect(solid('rgb(255, 0, 0)', '#000000')).toBe('#ff0000');
  });

  it('lays only the given share of a colour on top', () => {
    expect(solid('#ffffff', '#000000', 0.25)).toBe('#404040');
  });

  it('reads a colour it cannot parse as black rather than guessing', () => {
    expect(solid('$primary', '#ffffff')).toBe('#000000');
    expect(solid('#ggg', '#ffffff')).toBe('#000000');
    expect(solid('rgb(1, 2)', '#ffffff')).toBe('#000000');
    expect(solid('rgb(a, b, c)', '#ffffff')).toBe('#000000');
  });
});

describe('mapStylesFor', () => {
  it('paints the theme layer from the theme: land, roads, edges, tinted water and muted labels', () => {
    const styles = mapStylesFor('theme', dark);
    expect(colourOf(styles, undefined, 'geometry')).toBe('#0f0b1a');
    expect(colourOf(styles, 'road', 'geometry.fill')).toBe('#1c1530');
    expect(colourOf(styles, 'road', 'geometry.stroke')).toBe('#2e2648');
    expect(colourOf(styles, 'water', 'geometry')).toBe(solid('#8b5cf6', '#0f0b1a', 0.3));
    expect(colourOf(styles, undefined, 'labels.text.fill')).toBe(solid(dark.muted, '#0f0b1a'));
    expect(
      styles.filter((s) => s.stylers[0]?.visibility === 'off').map((s) => s.featureType),
    ).toEqual(['poi', 'transit']);
  });

  it("keeps Google's own light map, only quietened, for the light layer", () => {
    expect(mapStylesFor('light', dark)).toEqual([
      { featureType: 'poi', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    ]);
  });

  it('draws roads and labels in the text colour for the contrast layer', () => {
    const styles = mapStylesFor('contrast', dark);
    expect(colourOf(styles, 'road', 'geometry.fill')).toBe('#ffffff');
    expect(colourOf(styles, undefined, 'labels.text.fill')).toBe('#ffffff');
    expect(colourOf(styles, 'water', 'geometry')).toBe('#8b5cf6');
  });
});

describe('buildNearbyMapHtml', () => {
  const config: NearbyMapConfig = {
    apiKey: 'key with space',
    centre: { lat: 26.85, lng: 80.95 },
    radiusKm: 5,
    pins: [
      { key: '26.86,80.95', lat: 26.86, lng: 80.95, count: 2, label: 'Hack </script><img src=x>' },
    ],
    styles: mapStylesFor('theme', dark),
    accent: '#8b5cf6',
    onAccent: '#ffffff',
    ink: '#ffffff',
    paper: '#0f0b1a',
    youAreHere: 'You are here',
    reduceMotion: false,
  };

  it('loads Maps with the key encoded and the data the map draws', () => {
    const html = buildNearbyMapHtml(config);
    expect(html).toContain('maps/api/js?key=key%20with%20space&v=weekly&callback=init');
    expect(html).toContain('"radiusKm":5');
    expect(html).toContain('"centre":{"lat":26.85,"lng":80.95}');
    expect(html).toContain('"youAreHere":"You are here"');
    expect(html).toContain('background:#8b5cf6');
    expect(html).toContain('@keyframes pulse');
  });

  it('never lets a pod title end the script: every "<" in the data is escaped', () => {
    const html = buildNearbyMapHtml(config);
    const data = html.slice(html.indexOf('var D='), html.indexOf('function send'));
    expect(data).not.toContain('<');
    expect(data).toContain('Hack \\u003c/script>\\u003cimg src=x>');
    expect(html).toContain("b.setAttribute('aria-label',p.label)");
  });

  it('keeps a pin’s touches from the map, and still posts its place when clicked', () => {
    const source = /function makePin[\s\S]*?return \{el:b,p:p\};\n\}/.exec(
      buildNearbyMapHtml(config),
    )?.[0];
    const clicks: ((event: { stopPropagation: () => void }) => void)[] = [];
    const element = () => ({
      style: {},
      setAttribute: jest.fn(),
      appendChild: jest.fn(),
      addEventListener: (_: string, listener: (event: { stopPropagation: () => void }) => void) =>
        clicks.push(listener),
    });
    const shield = jest.fn();
    const send = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the page's script under test
    const run = new Function(
      'document',
      'google',
      'send',
      `${source}return makePin(...arguments[3]);`,
    );
    const google = { maps: { OverlayView: { preventMapHitsAndGesturesFrom: shield } } };
    const pin = run({ createElement: element }, google, send, [config.pins[0], 0, element()]);
    expect(shield).toHaveBeenCalledWith(pin.el);
    expect(clicks).toHaveLength(1);
    for (const click of clicks) click({ stopPropagation: jest.fn() });
    expect(send).toHaveBeenCalledWith({ type: 'place', key: '26.86,80.95' });
    // A Maps version without it still draws the pin.
    expect(() =>
      run({ createElement: element }, { maps: { OverlayView: {} } }, send, [
        config.pins[0],
        1,
        element(),
      ]),
    ).not.toThrow();
  });

  describe('send', () => {
    // The page's own send(), run against a stand-in window.
    const sendFrom = (html: string) => {
      const source = /function send\(m\)\{.*?\}\n/.exec(html)?.[0] ?? '';
      return (win: object, message: object) =>
        // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the page's script under test
        new Function('window', `${source}send(arguments[1]);`)(win, message);
    };

    it("posts to Android's bridge with exactly one string argument", () => {
      const calls: unknown[][] = [];
      // Android's @JavascriptInterface postMessage(String): any other arity throws.
      const bridge = {
        postMessage: (...args: unknown[]) => {
          if (args.length !== 1) throw new Error('Method not found');
          calls.push(args);
        },
      };
      sendFrom(buildNearbyMapHtml(config))({ ReactNativeWebView: bridge }, { type: 'ready' });
      expect(calls).toEqual([['{"type":"ready"}']]);
    });

    it('posts to the parent frame with a target origin on the web twin', () => {
      const parent = { postMessage: jest.fn() };
      sendFrom(buildNearbyMapHtml(config))({ parent }, { type: 'error' });
      expect(parent.postMessage).toHaveBeenCalledWith('{"type":"error"}', '*');
    });
  });

  it('stops the pulse and the pop when the device asks for less motion', () => {
    expect(buildNearbyMapHtml(config)).not.toContain('.pin,.ring{animation:none}');
    expect(buildNearbyMapHtml({ ...config, reduceMotion: true })).toContain(
      '.pin,.ring{animation:none}',
    );
  });
});

describe('parseMapMessage', () => {
  it('reads the map page’s own messages', () => {
    expect(parseMapMessage('{"type":"ready"}')).toEqual({ type: 'ready' });
    expect(parseMapMessage('{"type":"error"}')).toEqual({ type: 'error' });
    expect(parseMapMessage('{"type":"place","key":"1,2"}')).toEqual({ type: 'place', key: '1,2' });
  });

  it('ignores anything else posted to the page', () => {
    expect(parseMapMessage(undefined)).toBeNull();
    expect(parseMapMessage('not json')).toBeNull();
    expect(parseMapMessage('null')).toBeNull();
    expect(parseMapMessage('"text"')).toBeNull();
    expect(parseMapMessage('{"type":"place","key":3}')).toBeNull();
    expect(parseMapMessage('{"type":"other"}')).toBeNull();
  });
});
