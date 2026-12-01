import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { SIDE_LABEL, valuesOf } from '../../pages/reels/editor/labels';
import { REEL_EDIT_LIMITS } from '../../pages/reels/editor/limits';
import type { ReelLowerThird } from '../../pages/reels/types';
import { numberIn, toMs, toSeconds } from '../reel-live';

const LENGTHS = { title: 60, subtitle: 80 } as const;
const LONGEST_S = REEL_EDIT_LIMITS.maxTotalMs / 1000;

/** A name strip: who it names, where it sits, and when. */
export const buildReelStripSchema = (t: Translate) =>
  z.object({
    title: z
      .string()
      .trim()
      .min(1, t('marketing.videoGen.ending.textRequired'))
      .max(LENGTHS.title, t('marketing.videoGen.ending.textMax', { vars: { max: LENGTHS.title } })),
    subtitle: z.string().trim().max(LENGTHS.subtitle, t('marketing.videoGen.ending.textMax', { vars: { max: LENGTHS.subtitle } })),
    side: z.enum(valuesOf(SIDE_LABEL)),
    start: numberIn(t, 0, LONGEST_S),
    seconds: numberIn(t, REEL_EDIT_LIMITS.minLowerThirdMs / 1000, LONGEST_S),
  });

export type ReelStripFormValues = z.output<ReturnType<typeof buildReelStripSchema>>;

export const stripToForm = ({ title, subtitle, side, start_ms, duration_ms }: ReelLowerThird): ReelStripFormValues => ({
  title,
  subtitle,
  side,
  start: toSeconds(start_ms),
  seconds: toSeconds(duration_ms),
});

export const formToStrip = (id: string, { start, seconds, ...values }: ReelStripFormValues): ReelLowerThird => ({
  id,
  ...values,
  start_ms: toMs(start),
  duration_ms: toMs(seconds),
});

export interface ReelStripFormProps {
  strip: ReelLowerThird;
  onChange: (strip: ReelLowerThird) => void;
}
