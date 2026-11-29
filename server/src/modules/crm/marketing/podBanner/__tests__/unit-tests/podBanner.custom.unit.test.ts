/**
 * A CUSTOM layout's layers: runs of text and shapes become one SVG each, a
 * picture sits between them in the order the layout lists it, the background
 * picture and its scrim come first, and a picture that could not be fetched
 * is left out rather than breaking the banner.
 */
import { backgroundKey, designLayers, imageKey, neededPictures } from '../../podBanner.custom';
import { designSchema, type BannerDesign } from '../../podBanner.design';

const SIZE = { width: 1080, height: 1080 };
const ASSET = '665f1c2ab3d4e5f6a7b8c9d0';
const design = (raw: unknown): BannerDesign => designSchema(SIZE).parse(raw);

const text = { type: 'text', text: 'Jam night', x: 72, y: 72, width: 900, font: 'sans_bold', size: 80, color: '#FFFFFF' };
const rect = { type: 'rect', x: 0, y: 0, w: 100, h: 100, color: '#D7261E' };
const pill = { type: 'pill', text: 'Book', x: 540, y: 900, font: 'sans', size: 40, color: '#F7C52B', ink: '#111111', align: 'center' };
const wash = { type: 'wash', y: 0, h: 500, color: '#000000', from: 0.5, to: 0 };
const qr = { type: 'image', source: 'qr', x: 800, y: 800, w: 199.6, h: 200 };
const logo = { type: 'image', source: 'asset', asset_id: ASSET, x: 900, y: 40, w: 120, h: 60 };
const photo = { type: 'image', source: 'pod_photo', x: 0, y: 300, w: 1080, h: 400 };
const bytes = (tag: string) => Buffer.from(tag);

describe('picture keys', () => {
  it('names each picture the layout can ask for', () => {
    expect(imageKey({ source: 'asset', asset_id: ASSET, w: 10 })).toBe(`asset:${ASSET}`);
    expect(imageKey({ source: 'pod_photo', w: 10 })).toBe('pod_photo:0');
    expect(imageKey({ source: 'pod_photo', index: 2, w: 10 })).toBe('pod_photo:2');
    expect(imageKey({ source: 'qr', w: 199.6 })).toBe('qr:200');
    expect(imageKey({ source: 'venue_logo', w: 10 })).toBe('venue_logo');
    // A layer without its id (the layout rules refuse one) names a key no fetched picture is filed under.
    expect(imageKey({ source: 'asset', w: 10 })).toBe('asset:');
  });

  it('names the background picture, or none', () => {
    expect(backgroundKey({ color: '#000000', asset_id: ASSET })).toBe(`asset:${ASSET}`);
    expect(backgroundKey({ color: '#000000', pod_photo: 1 })).toBe('pod_photo:1');
    expect(backgroundKey({ color: '#000000' })).toBeNull();
  });

  it('lists every picture once', () => {
    const d = design({ background: { color: '#000000', pod_photo: 0 }, layers: [photo, logo, { ...logo, x: 10 }, qr, text] });
    expect(neededPictures(d)).toEqual(['pod_photo:0', `asset:${ASSET}`, 'qr:200']);
  });
});

describe('designLayers', () => {
  it('batches text and shapes into one SVG per run, with pictures between them in order', () => {
    const book = new Map([[`asset:${ASSET}`, bytes('logo')], ['qr:200', bytes('qr')]]);
    const layers = designLayers(design({ background: { color: '#000000' }, layers: [text, rect, logo, pill, wash, qr] }), SIZE, book);
    expect(layers.map((layer) => ('svg' in layer ? 'svg' : 'image'))).toEqual(['svg', 'image', 'svg', 'image']);
    const [first, picture, second] = layers;
    expect('svg' in first && first.svg.match(/<path /g)?.length).toBeGreaterThan(0);
    expect('svg' in first && first.svg).toContain('fill="#D7261E"');
    expect('image' in picture && picture.box).toEqual({ source: 'asset', x: 900, y: 40, w: 120, h: 60, shape: 'rect', radius: undefined, fit: 'cover' });
    expect('svg' in second && second.svg).toContain('linearGradient');
  });

  it('puts the background picture first, then its scrim with the words that follow', () => {
    const book = new Map([[`asset:${ASSET}`, bytes('bg')]]);
    const layers = designLayers(design({ background: { color: '#000000', asset_id: ASSET, scrim: { color: '#111111', opacity: 0.5 } }, layers: [text] }), SIZE, book);
    expect(layers).toHaveLength(2);
    expect(layers[0]).toEqual({ image: bytes('bg'), box: { source: 'background', x: 0, y: 0, w: 1080, h: 1080, shape: 'rect', fit: 'cover' } });
    expect('svg' in layers[1] && layers[1].svg).toContain('opacity="0.5"');
  });

  it('fits logos and the QR code inside their box and fills a photo box, unless told otherwise', () => {
    const book = new Map([['qr:200', bytes('q')], ['pod_photo:0', bytes('p')], ['brand_logo', bytes('b')]]);
    const brand = { type: 'image', source: 'brand_logo', x: 72, y: 72, w: 240, h: 64, shape: 'circle', fit: 'cover' };
    const layers = designLayers(design({ background: { color: '#000000' }, layers: [qr, photo, brand] }), SIZE, book);
    expect(layers.map((layer) => ('box' in layer ? [layer.box.fit, layer.box.shape] : null))).toEqual([
      ['contain', 'rect'],
      ['cover', 'rect'],
      ['cover', 'circle'],
    ]);
  });

  it('leaves out a picture that could not be fetched', () => {
    const layers = designLayers(design({ background: { color: '#000000', pod_photo: 0 }, layers: [logo, text] }), SIZE, new Map());
    expect(layers.map((layer) => ('svg' in layer ? 'svg' : 'image'))).toEqual(['svg']);
  });
});
