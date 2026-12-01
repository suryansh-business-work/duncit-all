import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { LOGO_ANIMATION_LABEL, valuesOf } from '../../pages/reels/editor/labels';
import { REEL_EDIT_LIMITS } from '../../pages/reels/editor/limits';
import type { ReelEndCard } from '../../pages/reels/types';
import { hexColor, numberIn, toMs, toSeconds } from '../reel-live';

const LENGTHS = { headline: 80, button: 40, link: 80 } as const;

const line = (t: Translate, max: number) => z.string().trim().max(max, t('marketing.videoGen.ending.textMax', { vars: { max } }));

/** The closing card: something to read, how long it stays, and how it looks. */
export const buildReelEndingSchema = (t: Translate) =>
  z
    .object({
      headline: line(t, LENGTHS.headline),
      button_label: line(t, LENGTHS.button),
      link_text: line(t, LENGTHS.link),
      seconds: numberIn(t, REEL_EDIT_LIMITS.minEndCardMs / 1000, REEL_EDIT_LIMITS.maxEndCardMs / 1000),
      background: hexColor(t),
      color: hexColor(t),
      logo_asset_id: z.string(),
      logo_animation: z.enum(valuesOf(LOGO_ANIMATION_LABEL)),
    })
    .refine((value) => Boolean(value.headline || value.button_label || value.logo_asset_id), {
      path: ['headline'],
      message: t('marketing.videoGen.ending.textRequired'),
    });

export type ReelEndingFormValues = z.output<ReturnType<typeof buildReelEndingSchema>>;

export function endingToForm({ duration_ms, headline, button_label, link_text, background, color, logo_asset_id, logo_animation }: ReelEndCard): ReelEndingFormValues {
  return { headline, button_label, link_text, background, color, logo_asset_id, logo_animation, seconds: toSeconds(duration_ms) };
}

export const formToEnding = ({ seconds, ...values }: ReelEndingFormValues): ReelEndCard => ({
  ...values,
  background: values.background.toUpperCase(),
  color: values.color.toUpperCase(),
  duration_ms: toMs(seconds),
});

/** A card nothing has been changed on yet. */
export const newEndCard = (headline: string): ReelEndCard => ({
  headline,
  button_label: '',
  link_text: '',
  duration_ms: 3000,
  background: '#000000',
  color: '#FFFFFF',
  logo_asset_id: '',
  logo_animation: 'POP',
});

export interface ReelEndingFormProps {
  card: ReelEndCard;
  pictures: readonly { value: string; label: string }[];
  onChange: (card: ReelEndCard) => void;
}
