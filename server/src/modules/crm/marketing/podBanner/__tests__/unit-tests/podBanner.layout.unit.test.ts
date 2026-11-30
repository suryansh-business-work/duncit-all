/**
 * Where a template banner puts things, before any picture is read: the logo
 * row beside the brand logo, the sticker above the button, how a background
 * changes the style's photo, and the landscape cover — which must never run
 * its words into its own price row at 628 px, in any style. Real bundled
 * fonts are measured; nothing is drawn.
 */
import { LOGO_H, LOGO_W, M } from '../../../podPromo/banner/banner.layout';
import { BANNER_FAMILIES } from '../../../podPromo/banner/banner.theme';
import { coverRowTop } from '../../../podPromo/banner/banner.slides';
import type { SlideCopy } from '../../../podPromo/banner/banner.copy';
import { BANNER_STYLES } from '../../../podPromo/podPromo.types';
import { coverTreatment, logoRow, planTemplate, stickerBox } from '../../podBanner.template';
import { landscapeCover, landscapeRowTop, LANDSCAPE_SPLIT } from '../../podBanner.landscape';
import { POD_BANNER_DIMENSIONS, POD_BANNER_SIZES } from '../../podBanner.types';
import type { SlideContext } from '../../../podPromo/banner/banner.layout';
import type { BannerStyle } from '../../../podPromo/podPromo.types';

const copy = (over: Partial<SlideCopy> = {}): SlideCopy => ({
  kicker: 'Coming up',
  title: 'Sunday Pickleball Social',
  weekday: 'Sunday',
  date: '6 Dec 2026',
  time: '6:00 PM – 8:00 PM',
  place: 'Smash Arena · Koramangala',
  price: '₹499',
  cta: 'Book now',
  about_heading: 'About',
  about: '',
  included_heading: 'Included',
  includes: [],
  host_heading: 'Host',
  host_name: '',
  host_line: '',
  venue_heading: 'Venue',
  venue_name: '',
  venue_address: '',
  venue_line: '',
  book_heading: 'Book',
  entry_label: 'Entry',
  scarcity: 'Few spots',
  scan_label: 'Scan',
  link_text: 'duncit.com/x',
  ...over,
});

const ctxFor = (size: keyof typeof POD_BANNER_DIMENSIONS, style: BannerStyle, over: Partial<SlideCopy> = {}, photo = true): SlideContext => {
  const family = BANNER_FAMILIES[style];
  return {
    ...POD_BANNER_DIMENSIONS[size],
    family,
    palette: family.palettes[0],
    copy: copy(over),
    has: { photo, venue_photo: false, host_photo: false, brand_logo: true, venue_logo: false, host_logo: false },
  };
};

describe('logoRow', () => {
  it('has no boxes without logos', () => {
    expect(logoRow(1080, 0)).toEqual([]);
  });

  it.each([1080, 1200])('puts up to three logos right to left at %d wide, clear of the brand logo and inside the margin', (width) => {
    const boxes = logoRow(width, 3);
    expect(boxes).toHaveLength(3);
    expect(boxes[0].x + boxes[0].w).toBe(width - M);
    for (const box of boxes) {
      expect(box).toMatchObject({ y: M, h: LOGO_H, fit: 'contain', w: 200 });
      expect(box.x).toBeGreaterThanOrEqual(M + LOGO_W);
    }
    expect(boxes[1].x + boxes[1].w).toBeLessThanOrEqual(boxes[0].x);
    expect(boxes[2].x + boxes[2].w).toBeLessThanOrEqual(boxes[1].x);
  });

  it('narrows the boxes rather than overlap when the canvas is tight', () => {
    const boxes = logoRow(800, 3);
    expect(boxes[0].w).toBeLessThan(200);
    expect(boxes.at(-1)?.x).toBeGreaterThanOrEqual(M + LOGO_W);
  });
});

describe('stickerBox', () => {
  it('sits bottom right just above the button row, about a fifth of the short side', () => {
    const box = stickerBox(1080, 1350, coverRowTop(1350));
    expect(box).toMatchObject({ w: 238, h: 238, x: 1080 - M - 238, y: coverRowTop(1350) - 24 - 238, fit: 'contain' });
  });

  it('never rises into the logo strip', () => {
    expect(stickerBox(1080, 400, 120).y).toBe(M + LOGO_H + 16);
  });
});

describe('coverTreatment', () => {
  it('keeps the style alone without a background, makes a lone background full-bleed, and panels a photo over one', () => {
    expect(coverTreatment(false, true)).toBeNull();
    expect(coverTreatment(false, false)).toBeNull();
    expect(coverTreatment(true, false)).toBe('full');
    expect(coverTreatment(true, true)).toBe('panel');
  });
});

describe('planTemplate', () => {
  it.each(POD_BANNER_SIZES)('plans a %s cover with the logo row and sticker', (size) => {
    const { width, height } = POD_BANNER_DIMENSIONS[size];
    const { plan, logos, sticker } = planTemplate(ctxFor(size, 'FESTIVE_BOLD'), size, { logos: 2, sticker: true });
    expect(plan.kind).toBe('COVER');
    expect(plan.svg).toContain(`width="${width}" height="${height}"`);
    expect(logos).toHaveLength(2);
    const rowTop = size === 'LANDSCAPE' ? landscapeRowTop(height) : coverRowTop(height);
    expect(sticker).toMatchObject({ y: expect.any(Number) });
    expect((sticker?.y ?? 0) + (sticker?.h ?? 0)).toBeLessThanOrEqual(rowTop);
  });

  it('leaves the sticker out when none was picked', () => {
    expect(planTemplate(ctxFor('SQUARE', 'SPORT_NIGHT'), 'SQUARE', { logos: 0, sticker: false })).toMatchObject({ logos: [], sticker: null });
  });
});

describe('landscapeCover', () => {
  const long = {
    kicker: 'A very long kicker that will not fit',
    title: 'The Grand Sunday Evening Community Pickleball And Board Games Social Mixer',
    place: 'Smash Arena Indoor Courts, 4th Block, Koramangala, Bengaluru, Karnataka',
    time: '6:00 PM – 10:30 PM',
  };

  it.each(BANNER_STYLES)('keeps every block of words above the price row in %s, even with long copy', (style) => {
    for (const over of [{}, long]) {
      const plan = landscapeCover(ctxFor('LANDSCAPE', style, over));
      expect(plan.rowTop).toBe(landscapeRowTop(628));
      expect(plan.textBottom).toBeLessThan(plan.rowTop);
    }
  });

  it('puts the photo in the right column for a panel style and under everything for a full-bleed one', () => {
    const festive = landscapeCover(ctxFor('LANDSCAPE', 'FESTIVE_BOLD'));
    expect(festive.images.find((slot) => slot.source === 'photo')).toMatchObject({ x: Math.round(1200 * LANDSCAPE_SPLIT), y: 0, h: 628 });
    const night = landscapeCover(ctxFor('LANDSCAPE', 'SPORT_NIGHT'));
    expect(night.images.find((slot) => slot.source === 'photo')).toMatchObject({ x: 0, y: 0, w: 1200, h: 628 });
  });

  it('leaves the place row out for a pod with no place', () => {
    const withPlace = landscapeCover(ctxFor('LANDSCAPE', 'PLAYFUL_PASTEL'));
    const without = landscapeCover(ctxFor('LANDSCAPE', 'PLAYFUL_PASTEL', { place: '' }));
    expect(without.textBottom).toBeLessThan(withPlace.textBottom);
    expect(without.svg.length).toBeLessThan(withPlace.svg.length);
  });

  it('draws no photo slot without a photo, and always the brand logo', () => {
    const plan = landscapeCover(ctxFor('LANDSCAPE', 'ELEGANT_SERIF', {}, false));
    expect(plan.images.map((slot) => slot.source)).toEqual(['brand_logo']);
  });
});
