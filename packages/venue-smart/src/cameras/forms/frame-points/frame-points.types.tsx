import { z } from 'zod';
import { isNumberBetween } from '@duncit/forms/schemas';
import type { VenueFramePoint } from '@duncit/utils';
import type { FloorT } from '../../../common/copy';

/** Two corners of a line or a box, typed as whole percents of the picture (0 to 100) — the keyboard way to draw. */
export const makeFramePointsSchema = (t: FloorT) => {
  const percent = z
    .string()
    .trim()
    .refine((value) => isNumberBetween(value, 0, 100), { error: t('venueSmartWebFloor.cameras.percentRange') });
  return z.object({ x1: percent, y1: percent, x2: percent, y2: percent });
};

export type FramePointsValues = z.input<ReturnType<typeof makeFramePointsSchema>>;

const toPercent = (fraction: number) => String(Math.round(fraction * 100));

/** The fields for two points already drawn, or blank ones. */
export function framePointsDefaults(from: VenueFramePoint | null, to: VenueFramePoint | null): FramePointsValues {
  if (!from || !to) return { x1: '', y1: '', x2: '', y2: '' };
  return { x1: toPercent(from.x), y1: toPercent(from.y), x2: toPercent(to.x), y2: toPercent(to.y) };
}

/** The typed percents back as two points in fractions of the picture. */
export const toFramePoints = (values: FramePointsValues): [VenueFramePoint, VenueFramePoint] => [
  { x: Number(values.x1) / 100, y: Number(values.y1) / 100 },
  { x: Number(values.x2) / 100, y: Number(values.y2) / 100 },
];
