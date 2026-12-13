import { z } from 'zod';
import { CAPTION_CUE_MAX_CHARS, CAPTION_MAX_CUES } from '@duncit/utils';
import type { Translate } from './translate';

/**
 * One caption track as the Website portal's caption editor saves it (and the
 * server's `saveVideoCaptions` checks): up to {@link CAPTION_MAX_CUES} cues,
 * each a whole-millisecond start ≥ 0, an end after it and 1..{@link CAPTION_CUE_MAX_CHARS}
 * characters of text, in start order with no two on screen at once.
 */
export interface CaptionCueMessages {
  startInvalid: string;
  endAfterStart: string;
  textRequired: string;
  textTooLong: string;
  tooMany: string;
  outOfOrder: string;
  overlap: string;
}

/** The editor's sentences, from `websiteApp.apps.captions.*`. */
export const captionCueMessages = (t: Translate): CaptionCueMessages => ({
  startInvalid: t('websiteApp.apps.captions.startInvalid'),
  endAfterStart: t('websiteApp.apps.captions.endAfterStart'),
  textRequired: t('websiteApp.apps.captions.textRequired'),
  textTooLong: t('websiteApp.apps.captions.textTooLong', { vars: { max: CAPTION_CUE_MAX_CHARS } }),
  tooMany: t('websiteApp.apps.captions.tooMany', { vars: { max: CAPTION_MAX_CUES } }),
  outOfOrder: t('websiteApp.apps.captions.outOfOrder'),
  overlap: t('websiteApp.apps.captions.overlap'),
});

export const makeCaptionCuesSchema = (m: CaptionCueMessages) =>
  z
    .array(
      z
        .object({
          start_ms: z.number(m.startInvalid).int(m.startInvalid).min(0, m.startInvalid),
          end_ms: z.number(m.endAfterStart).int(m.endAfterStart),
          text: z.string(m.textRequired).trim().min(1, m.textRequired).max(CAPTION_CUE_MAX_CHARS, m.textTooLong),
        })
        .refine((cue) => cue.end_ms > cue.start_ms, { path: ['end_ms'], message: m.endAfterStart }),
    )
    .max(CAPTION_MAX_CUES, m.tooMany)
    .superRefine((cues, ctx) => {
      cues.forEach((cue, index) => {
        const previous = cues[index - 1];
        if (!previous) return;
        if (cue.start_ms < previous.start_ms) ctx.addIssue({ code: 'custom', path: [index, 'start_ms'], message: m.outOfOrder });
        else if (cue.start_ms < previous.end_ms) ctx.addIssue({ code: 'custom', path: [index, 'start_ms'], message: m.overlap });
      });
    });

export type CaptionCuesValues = z.infer<ReturnType<typeof makeCaptionCuesSchema>>;
