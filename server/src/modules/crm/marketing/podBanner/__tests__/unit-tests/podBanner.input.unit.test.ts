/**
 * What may be sent to make or change a banner, checked the same way for the
 * console form and an MCP client; the canvas a layout is written for; and a
 * stored banner as the API answers it.
 */
import { Types } from 'mongoose';
import { GraphQLError } from 'graphql';
import { parseCreate, parseDesignInput, parseUpdate } from '../../podBanner.input';
import { bannerCanvas, BANNER_FONTS } from '../../podBanner.target';
import { pubBanner } from '../../podBanner.pub';
import type { PodBannerDoc } from '../../podBanner.model';

const A = '665f1c2ab3d4e5f6a7b8c9d1';
const B = '665f1c2ab3d4e5f6a7b8c9d2';

const message = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof GraphQLError) return error.message;
    throw error;
  }
  throw new Error('expected a refusal');
};

describe('parseCreate', () => {
  it('turns a full form into the stored choices, ids lower-cased and blanks empty', () => {
    expect(
      parseCreate({ pod: ' https://duncit.com/aB3xY9Zq ', size: 'STORY', name: ' Diwali ', style: 'FESTIVE_BOLD', background_asset_id: A.toUpperCase(), photo_asset_id: B, logo_asset_ids: [A, B], sticker_asset_id: A, headline: ' Big night ', cta_text: 'Join' })
    ).toEqual({
      pod: 'https://duncit.com/aB3xY9Zq',
      size: 'STORY',
      name: 'Diwali',
      choices: { style: 'FESTIVE_BOLD', background_asset_id: A, photo_asset_id: B, logo_asset_ids: [A, B], sticker_asset_id: A, headline: 'Big night', cta_text: 'Join' },
    });
  });

  it('reads the least a form sends: a pod and a size', () => {
    expect(parseCreate({ pod: 'jam-night', size: 'SQUARE' })).toEqual({
      pod: 'jam-night',
      size: 'SQUARE',
      name: '',
      choices: { style: null, background_asset_id: null, photo_asset_id: null, logo_asset_ids: [], sticker_asset_id: null, headline: '', cta_text: '' },
    });
  });

  it.each([
    [{ pod: '  ' }, 'pod: Give the pod: a link to its page, its short link or its id.'],
    [{ size: 'BANNER' }, 'size: Pick PORTRAIT, SQUARE, STORY or LANDSCAPE.'],
    [{ style: 'NEON' }, 'style: Pick one of the Duncit banner styles.'],
    [{ logo_asset_ids: [A, B, '665f1c2ab3d4e5f6a7b8c9d3', '665f1c2ab3d4e5f6a7b8c9d4'] }, 'logo_asset_ids: At most 3 logos.'],
    [{ logo_asset_ids: [A, A] }, 'logo_asset_ids: The same logo is picked twice.'],
    [{ photo_asset_id: 'photo.png' }, 'photo_asset_id: Use the id of a Media Library image.'],
    [{ headline: 'h'.repeat(61) }, 'headline: A headline is at most 60 characters.'],
    [{ cta_text: 'c'.repeat(19) }, 'cta_text: The button text is at most 18 characters.'],
    [{ name: 'n'.repeat(81) }, 'name: A name is at most 80 characters.'],
  ])('refuses %p', (change, expected) => {
    expect(message(() => parseCreate({ pod: 'jam-night', size: 'SQUARE', ...change }))).toBe(expected);
  });

  it('takes the limits exactly: 3 logos, a 60-character headline, 18-character button', () => {
    const ids = [A, B, '665f1c2ab3d4e5f6a7b8c9d3'];
    expect(parseCreate({ pod: 'p', size: 'SQUARE', logo_asset_ids: ids, headline: 'h'.repeat(60), cta_text: 'c'.repeat(18) }).choices.logo_asset_ids).toEqual(ids);
  });
});

describe('parseUpdate and parseDesignInput', () => {
  it('changes a template banner without naming the pod', () => {
    expect(parseUpdate({ size: 'LANDSCAPE', style: null, logo_asset_ids: null })).toMatchObject({ size: 'LANDSCAPE', name: '', choices: { style: null, logo_asset_ids: [] } });
  });

  it('asks for a size on an update', () => {
    expect(message(() => parseUpdate({}))).toBe('size: Pick PORTRAIT, SQUARE, STORY or LANDSCAPE.');
  });

  it('takes a pod, a size and a layout', () => {
    expect(parseDesignInput({ pod: 'jam', size: 'PORTRAIT', design_json: '{}' })).toEqual({ pod: 'jam', size: 'PORTRAIT', name: '', design_json: '{}' });
    expect(message(() => parseDesignInput({ pod: 'jam', size: 'PORTRAIT', design_json: '' }))).toBe('design_json: Write the layout.');
  });
});

describe('bannerCanvas', () => {
  it.each([
    ['PORTRAIT', 1080, 1350],
    ['SQUARE', 1080, 1080],
    ['STORY', 1080, 1920],
    ['LANDSCAPE', 1200, 628],
  ] as const)('describes a %s canvas', (size, width, height) => {
    const canvas = bannerCanvas(size);
    expect(canvas).toMatchObject({ size, width, height, safe_margin: 72, fonts: BANNER_FONTS });
    expect(canvas.palettes.map((palette) => palette.style)).toEqual(['FESTIVE_BOLD', 'ELEGANT_SERIF', 'SPORT_NIGHT', 'PLAYFUL_PASTEL', 'CALM_WELLNESS']);
    for (const palette of canvas.palettes) expect(palette.accent).toMatch(/^#[\dA-F]{6}$/i);
  });

  it('names a font for every role a layout may use', () => {
    expect(BANNER_FONTS.map((font) => font.role)).toEqual(['display', 'serif', 'sans', 'sans_bold']);
  });
});

describe('pubBanner', () => {
  const base = {
    _id: new Types.ObjectId(),
    name: 'Jam night · Square',
    pod_id: new Types.ObjectId(),
    pod_title: 'Jam night',
    pod_start: new Date('2026-12-04T14:30:00.000Z'),
    club_name: 'Music Club',
    city_name: 'Bengaluru',
    pod_url: 'https://mweb.duncit.com/pod/jam',
    size: 'SQUARE',
    width: 1080,
    height: 1080,
    image_url: 'https://ik.imagekit.io/d/b.jpg',
    asset_ids: [new Types.ObjectId(A)],
    tracking_url: 'https://duncit.com/aB3xY9Zq',
    created_by_name: 'Asha',
    updated_by_name: 'Asha',
    created_at: new Date('2026-11-29T10:00:00.000Z'),
    updated_at: new Date('2026-11-29T10:00:00.000Z'),
  };

  it('answers a template banner with its choices and no layout', () => {
    const doc = { ...base, engine: 'TEMPLATE', design: null, template: { style: null, background_asset_id: null, photo_asset_id: new Types.ObjectId(B), logo_asset_ids: [new Types.ObjectId(A)], sticker_asset_id: null, headline: '', cta_text: '' } } as unknown as PodBannerDoc;
    expect(pubBanner(doc)).toMatchObject({
      engine: 'TEMPLATE',
      design_json: '',
      template: { style: null, photo_asset_id: B, logo_asset_ids: [A], background_asset_id: null, sticker_asset_id: null },
      pod_start: '2026-12-04T14:30:00.000Z',
      asset_ids: [A],
      created_at: '2026-11-29T10:00:00.000Z',
    });
  });

  it('answers a custom banner with its layout as JSON and no template', () => {
    const design = { background: { color: '#000000' }, layers: [] };
    const doc = { ...base, engine: 'CUSTOM', template: null, design } as unknown as PodBannerDoc;
    expect(pubBanner(doc)).toMatchObject({ engine: 'CUSTOM', template: null, design_json: JSON.stringify(design) });
  });
});
