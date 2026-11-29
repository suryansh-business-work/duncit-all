/**
 * A template banner's layers in order, from real tiny pictures: a background
 * with a photo goes under a scrim with the photo in the style's panel, a lone
 * background becomes the full-bleed photo, and the brand logo falls back to
 * the bundled wordmark. Logos and the sticker always come last, on top.
 */
import sharp from 'sharp';
import type { SlideCopy } from '../../../podPromo/banner/banner.copy';
import * as slides from '../../../podPromo/banner/banner.slides';
import { templateLayers } from '../../podBanner.template';

const png = (color: string) => sharp({ create: { width: 60, height: 40, channels: 4, background: color } }).png().toBuffer();

const copy: SlideCopy = {
  kicker: 'Coming up',
  title: 'Jam night',
  weekday: 'Friday',
  date: '4 Dec 2026',
  time: '8:00 PM',
  place: 'The Loft',
  price: 'Free',
  cta: 'Book now',
  about_heading: '',
  about: '',
  included_heading: '',
  includes: [],
  host_heading: '',
  host_name: '',
  host_line: '',
  venue_heading: '',
  venue_name: '',
  venue_address: '',
  venue_line: '',
  book_heading: '',
  entry_label: '',
  scarcity: '',
  scan_label: '',
  link_text: '',
};

const kinds = (layers: Awaited<ReturnType<typeof templateLayers>>['layers']) => layers.map((layer) => ('svg' in layer ? 'svg' : layer.box.source));

describe('templateLayers', () => {
  it('lays a background under a scrim and the photo in the panel, then the words, the brand logo, the logos and the sticker', async () => {
    const [background, photo, brand, logo, sticker] = await Promise.all([png('#224466'), png('#cc3344'), png('#ffffff'), png('#00aa00'), png('#ffcc00')]);
    const { canvas, layers } = await templateLayers({ size: 'STORY', style: 'FESTIVE_BOLD', copy, pictures: { background, photo, brand, logos: [logo, logo], sticker } });
    expect(canvas).toMatchObject({ width: 1080, height: 1920 });
    expect(kinds(layers)).toEqual(['background', 'svg', 'photo', 'svg', 'brand_logo', 'logo', 'logo', 'sticker']);
    expect(layers[0]).toMatchObject({ image: background });
    expect(layers.find((layer) => 'box' in layer && layer.box.source === 'photo')).toMatchObject({ image: photo, box: { shape: 'round' } });
    expect(layers.find((layer) => 'box' in layer && layer.box.source === 'brand_logo')).toMatchObject({ image: brand });
  });

  it('makes a lone background the full-bleed picture, even in a panel style', async () => {
    const background = await png('#224466');
    const { layers } = await templateLayers({ size: 'SQUARE', style: 'ELEGANT_SERIF', copy, pictures: { background, logos: [] } });
    expect(kinds(layers)).toEqual(['photo', 'svg', 'brand_logo']);
    expect(layers[0]).toMatchObject({ image: background, box: { x: 0, y: 0, w: 1080, h: 1080 } });
  });

  it('draws the style alone with the bundled wordmark when no picture is given', async () => {
    const { canvas, layers } = await templateLayers({ size: 'LANDSCAPE', style: 'SPORT_NIGHT', copy, pictures: { logos: [] } });
    expect(canvas).toMatchObject({ width: 1200, height: 628 });
    expect(kinds(layers)).toEqual(['svg', 'brand_logo']);
    expect(layers[1]).toMatchObject({ image: expect.any(Buffer) });
  });

  it('leaves out a slot the template has no picture for', async () => {
    const plan = { kind: 'COVER' as const, background: '#000000', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>', images: [{ source: 'qr' as const, x: 0, y: 0, w: 10, h: 10, shape: 'rect' as const, fit: 'contain' as const, layer: 'over' as const }] };
    jest.spyOn(slides, 'coverSlide').mockReturnValueOnce(plan);
    const { layers } = await templateLayers({ size: 'SQUARE', style: 'FESTIVE_BOLD', copy, pictures: { photo: await png('#cc3344'), logos: [] } });
    expect(kinds(layers)).toEqual(['svg']);
  });

  it('puts a photo where its style does: full-bleed in a full style', async () => {
    const photo = await png('#cc3344');
    const { layers } = await templateLayers({ size: 'PORTRAIT', style: 'CALM_WELLNESS', copy, pictures: { photo, logos: [] } });
    expect(layers[0]).toMatchObject({ image: photo, box: { x: 0, y: 0, w: 1080, h: 1350 } });
  });
});
