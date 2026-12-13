import { z } from 'zod';
import { arr, filled, finite, gte, int, maxItems, maxLen, num, obj, shape, str, trim } from '@utils/zod-fields';

/**
 * The rules a caption track meets — twins of `@duncit/utils` CAPTION_CUE_MAX_CHARS
 * / CAPTION_MAX_CUES and `@duncit/forms/schemas` makeCaptionCuesSchema, which
 * the server mirrors rather than imports.
 */
export const CAPTION_CUE_MAX_CHARS = 200;
export const CAPTION_MAX_CUES = 2000;

const cueSchema = obj(
  shape(
    {
      start_ms: num(finite().check(int(), gte(0, 'A caption cannot start before the video'))),
      end_ms: num(finite().check(int(), gte(0))),
      text: str(z.string().check(filled('Write the caption text'), maxLen(CAPTION_CUE_MAX_CHARS)), {
        required: 'Write the caption text',
        transforms: [trim],
      }),
    },
    { tests: [{ message: 'A caption must end after it starts', test: (cue) => Number(cue.end_ms) > Number(cue.start_ms) }] }
  )
);

type Cue = { start_ms: number; end_ms: number; text: string };

/** In time order, and each cue over before the next one starts. */
const inOrder = (cues: readonly Cue[]) => cues.every((cue, index) => index === 0 || cues[index - 1].end_ms <= cue.start_ms);

export const captionCuesSchema = arr(
  z
    .array(cueSchema)
    .check(maxItems(CAPTION_MAX_CUES, `At most ${CAPTION_MAX_CUES} captions`))
    .refine((cues) => inOrder(cues as Cue[]), 'Captions must be in time order and must not overlap'),
  { required: 'Add the captions' }
);

export type CaptionCuesInput = Cue[];
