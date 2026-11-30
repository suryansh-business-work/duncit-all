import { LOGO_H, M, brandLogo, startCanvas, type ImageSlot, type SlideContext, type SlidePlan } from '../podPromo/banner/banner.layout';

/**
 * The cover in landscape (1200x628): the portrait cover stacks its title,
 * date, time and place top-down over 1,350 px and would run into its own
 * price row at 628, so the wide banner gets two columns — the words on the
 * left, the photo filling the right — with the same blocks, sizes cut down to
 * the height, and every block inside the safe margin.
 */
export const LANDSCAPE_SPLIT = 0.58;

/** Top of the price-and-button row; nothing above it may reach below this. */
export const landscapeRowTop = (height: number) => height - M - 64;

export interface LandscapePlan extends SlidePlan {
  /** Where the last block of words ended — always above rowTop. */
  textBottom: number;
  rowTop: number;
}

export function landscapeCover(ctx: SlideContext): LandscapePlan {
  const { width: W, height: H, family, palette, copy } = ctx;
  const full = family.cover_photo === 'full' && ctx.has.photo;
  const split = Math.round(W * LANDSCAPE_SPLIT);
  const canvas = startCanvas(ctx, full);
  const images: ImageSlot[] = [];
  if (ctx.has.photo) {
    images.push(
      full
        ? { source: 'photo', x: 0, y: 0, w: W, h: H, shape: 'rect', fit: 'cover', layer: 'under' }
        : { source: 'photo', x: split, y: 0, w: W - split, h: H, shape: 'rect', fit: 'cover', layer: 'under' }
    );
  }
  const inner = split - 2 * M;
  const rowTop = landscapeRowTop(H);

  let y = M + LOGO_H + 20;
  y = canvas.text({ text: copy.kicker, role: family.body_font, size: 24, x: M, y, width: inner, maxLines: 1, fill: palette.accent, upper: true });
  y = canvas.text({
    text: copy.title,
    role: family.title_font,
    size: 64,
    minSize: 40,
    x: M,
    y: y + 12,
    width: inner,
    maxLines: 2,
    fill: palette.ink,
    leading: 1.05,
    upper: family.upper_title,
  });
  y = canvas.text({ text: `${copy.weekday}, ${copy.date}`, role: family.body_font, size: 30, x: M, y: y + 16, width: inner, maxLines: 1, fill: palette.accent });
  y = canvas.text({ text: copy.time, role: family.body_font, size: 24, x: M, y: y + 8, width: inner, maxLines: 1, fill: palette.ink });
  // Every block above is capped in lines and size, so even a two-line title leaves the place its row (the unit test holds it there in every style).
  if (copy.place) {
    y = canvas.text({ text: copy.place, role: family.body_font, size: 22, x: M, y: y + 8, width: inner, maxLines: 1, fill: palette.muted });
  }

  canvas.text({ text: copy.price, role: family.title_font, size: 48, minSize: 32, x: M, y: rowTop + 4, width: inner / 2, maxLines: 1, fill: palette.accent });
  canvas.pill(copy.cta, { role: 'sans_bold', size: 26, x: M + inner, y: rowTop + 6, fill: palette.accent, ink: palette.accent_ink, radius: family.radius, align: 'right', maxWidth: inner / 2 });
  return { kind: 'COVER', background: palette.bg, svg: canvas.toString(), images: [...images, ...brandLogo(ctx)], textBottom: y, rowTop };
}
