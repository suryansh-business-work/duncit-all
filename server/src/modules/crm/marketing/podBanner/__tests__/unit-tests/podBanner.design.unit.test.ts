/**
 * A CUSTOM banner's layout: the exact format designPodBanner describes,
 * strict about keys, colours and ranges for the canvas, with every refusal
 * naming the value's path so an AI client can fix just that value.
 */
import { GraphQLError } from 'graphql';
import { designSchema, parseDesign, type BannerDesign } from '../../podBanner.design';

const SQUARE = { width: 1080, height: 1080 };
const ASSET = '665f1c2ab3d4e5f6a7b8c9d0';

const text = { type: 'text', text: 'Jam night', x: 72, y: 120, width: 936, font: 'display', size: 120, color: '#FFFFFF' };
const valid = {
  background: { color: '#1A2B3C', asset_id: ASSET, scrim: { color: '#000000', opacity: 0.4 } },
  layers: [
    text,
    { type: 'image', source: 'asset', asset_id: ASSET, x: 900, y: 40, w: 120, h: 60, fit: 'contain' },
    { type: 'image', source: 'pod_photo', index: 1, x: 72, y: 400, w: 936, h: 400, shape: 'round', radius: 32 },
    { type: 'image', source: 'qr', x: 820, y: 820, w: 200, h: 200 },
    { type: 'rect', x: 0, y: 900, w: 1080, h: 180, color: '#D7261E', opacity: 0.9, radius: 0 },
    { type: 'pill', text: 'Book now', x: 1008, y: 960, font: 'sans_bold', size: 40, color: '#F7C52B', ink: '#4A0D0A', align: 'right', max_width: 400 },
    { type: 'wash', y: 0, h: 540, color: '#000000', from: 0.6, to: 0 },
  ],
};

const refusal = (json: string): string => {
  try {
    parseDesign(json, SQUARE);
  } catch (error) {
    if (error instanceof GraphQLError) {
      expect(error.extensions.code).toBe('BAD_USER_INPUT');
      return error.message;
    }
    throw error;
  }
  throw new Error('expected a refusal');
};
const withLayer = (layer: Record<string, unknown>) => JSON.stringify({ background: { color: '#000000' }, layers: [layer] });

describe('parseDesign', () => {
  it('takes every layer type the format describes, filling max_lines', () => {
    const design: BannerDesign = parseDesign(JSON.stringify(valid), SQUARE);
    expect(design.layers.map((layer) => layer.type)).toEqual(['text', 'image', 'image', 'image', 'rect', 'pill', 'wash']);
    expect(design.layers[0]).toMatchObject({ type: 'text', max_lines: 3 });
  });

  it('refuses text that is not JSON', () => {
    expect(refusal('{layers: [')).toBe('design_json: It is not valid JSON.');
  });

  it('refuses a layout longer than 100,000 characters before parsing it', () => {
    expect(refusal(' '.repeat(100_001))).toBe('design_json: The layout is longer than 100000 characters.');
  });

  it('names the path of each bad value', () => {
    const message = refusal(withLayer({ ...text, size: 500, color: 'red' }));
    expect(message.split('\n')).toEqual(['design_json.layers.0.size: Use 12 to 300.', 'design_json.layers.0.color: Use a colour like #1A2B3C.']);
  });

  it('refuses a key the format does not have, at any depth', () => {
    expect(refusal(withLayer({ ...text, rotate: 45 }))).toMatch(/^design_json\.layers\.0: .*rotate/);
    expect(refusal(JSON.stringify({ ...valid, theme: 'x' }))).toMatch(/^design_json: .*theme/);
    expect(refusal(JSON.stringify({ background: { color: '#000000', blur: 3 }, layers: [text] }))).toMatch(/^design_json\.background: .*blur/);
  });

  it('refuses a layer type it does not know', () => {
    expect(refusal(withLayer({ type: 'video', x: 0 }))).toBe('design_json.layers.0.type: type must be text, image, rect, pill or wash.');
  });

  it.each([
    [{ ...text, size: 12 }, true],
    [{ ...text, size: 300 }, true],
    [{ ...text, size: 11.9 }, false],
    [{ ...text, x: -1080 }, true],
    [{ ...text, x: -1081 }, false],
    [{ ...text, y: 2160 }, true],
    [{ ...text, y: 2161 }, false],
    [{ ...text, width: 0 }, false],
    [{ ...text, max_lines: 12 }, true],
    [{ ...text, max_lines: 13 }, false],
    [{ ...text, max_lines: 1.5 }, false],
    [{ ...text, leading: 0.8 }, true],
    [{ ...text, leading: 2.6 }, false],
    [{ ...text, text: 't'.repeat(400) }, true],
    [{ ...text, text: 't'.repeat(401) }, false],
    [{ ...text, text: '   ' }, false],
    [{ ...text, min_size: 60 }, true],
    [{ ...text, min_size: 130 }, false],
    [{ ...text, font: 'comic' }, false],
    [{ ...text, align: 'right' }, false],
  ])('holds a text layer to its ranges: %p → %p', (layer, ok) => {
    expect(designSchema(SQUARE).safeParse({ background: { color: '#000000' }, layers: [layer] }).success).toBe(ok);
  });

  it('asks for an asset id with source asset, and only there', () => {
    const image = { type: 'image', x: 0, y: 0, w: 10, h: 10 };
    expect(refusal(withLayer({ ...image, source: 'asset' }))).toBe('design_json.layers.0.asset_id: asset_id is needed when source is asset.');
    expect(refusal(withLayer({ ...image, source: 'qr', asset_id: ASSET }))).toBe('design_json.layers.0.asset_id: asset_id is only for source asset.');
    expect(refusal(withLayer({ ...image, source: 'brand_logo', index: 0 }))).toBe('design_json.layers.0.index: index is only for source pod_photo.');
    expect(refusal(withLayer({ ...image, source: 'asset', asset_id: 'logo.png' }))).toBe('design_json.layers.0.asset_id: Use the id of a Media Library image.');
    expect(refusal(withLayer({ ...image, source: 'sticker' }))).toMatch(/^design_json\.layers\.0\.source: Use asset, pod_photo/);
  });

  it('takes one background picture at most', () => {
    expect(refusal(JSON.stringify({ background: { color: '#000000', asset_id: ASSET, pod_photo: 0 }, layers: [text] }))).toBe(
      'design_json.background.pod_photo: Use asset_id or pod_photo, not both.'
    );
  });

  it('asks for a background colour and at least one layer, and at most 60', () => {
    expect(refusal(JSON.stringify({ background: {}, layers: [text] }))).toMatch(/^design_json\.background\.color: /);
    expect(refusal(JSON.stringify({ background: { color: '#000000' }, layers: [] }))).toBe('design_json.layers: Add at least one layer.');
    expect(refusal(JSON.stringify({ background: { color: '#000000' }, layers: Array.from({ length: 61 }, () => text) }))).toBe('design_json.layers: At most 60 layers.');
    expect(designSchema(SQUARE).safeParse({ background: { color: '#000000' }, layers: Array.from({ length: 60 }, () => text) }).success).toBe(true);
  });

  it('measures ranges against the canvas size', () => {
    const wide = { ...text, x: 2300 };
    expect(designSchema({ width: 1200, height: 628 }).safeParse({ background: { color: '#000000' }, layers: [wide] }).success).toBe(true);
    expect(designSchema(SQUARE).safeParse({ background: { color: '#000000' }, layers: [wide] }).success).toBe(false);
  });

  it('holds opacities, washes and pills to their ranges', () => {
    expect(refusal(withLayer({ type: 'wash', y: 0, h: 100, color: '#000000', from: 1.2, to: 0 }))).toBe('design_json.layers.0.from: Use 0 to 1.');
    expect(refusal(withLayer({ type: 'rect', x: 0, y: 0, w: 10, h: 10, color: '#000000', opacity: -0.1 }))).toBe('design_json.layers.0.opacity: Use 0 to 1.');
    expect(refusal(withLayer({ type: 'pill', text: 'Go', x: 0, y: 0, font: 'sans', size: 40, color: '#000000', ink: '#fff' }))).toBe('design_json.layers.0.ink: Use a colour like #1A2B3C.');
  });
});
