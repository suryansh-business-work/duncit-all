import { z } from 'zod';
import { arr, filled, finite, gte, int, lte, matches, maxItems, maxLen, num, obj, shape, str, trim, uppercase } from '@utils/zod-fields';
import {
  MAX_RENDITIONS,
  PAIR_KEY_MAX,
  PAIR_KEY_PATTERN,
  RENDITION_LABEL_MAX,
  RENDITION_MAX_HEIGHT,
  RENDITION_MIN_HEIGHT,
} from './learning.constants';

/**
 * The Learning additions to a video's input: the key that pairs its English and
 * Hindi recordings, its lower-quality copies and its size. Each is left out
 * when an older Support portal build saves the video, and then an edit keeps
 * what is stored.
 */

/** No video is bigger than a terabyte; a typo (bits for bytes, extra zeros) is. */
export const TUTORIAL_MAX_BYTES = 1_000_000_000_000;

const isHttps = (value: string) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/** CRM-001. Stored upper-case so CRM-001 and crm-001 can never be two videos; '' removes it. */
export const pairKey = str(
  z
    .string()
    .check(maxLen(PAIR_KEY_MAX, `Keep the pair key under ${PAIR_KEY_MAX} characters`))
    .check(matches(PAIR_KEY_PATTERN, { message: 'Use letters, digits, dots, dashes and underscores, like CRM-001', excludeEmptyString: true }))
    .optional(),
  { transforms: [trim, uppercase] }
);

export const videoBytes = num(finite().check(int('The size is a whole number of bytes'), gte(0), lte(TUTORIAL_MAX_BYTES)).optional());

const distinct = (values: readonly (string | number)[]) => new Set(values).size === values.length;

type Rendition = { label: string; height: number };

/** Lower-quality copies of the video, best first once saved. Left out, an edit keeps them; [] removes them. */
export const renditions = arr(
  z
    .array(
      obj(
        shape({
          label: str(z.string().check(filled('Name the quality, like 720p'), maxLen(RENDITION_LABEL_MAX, `Keep the quality name under ${RENDITION_LABEL_MAX} characters`)), {
            required: 'Name the quality, like 720p',
            transforms: [trim],
          }),
          height: num(
            finite().check(
              int('The picture height is a whole number of pixels'),
              gte(RENDITION_MIN_HEIGHT, `The picture height is at least ${RENDITION_MIN_HEIGHT} pixels`),
              lte(RENDITION_MAX_HEIGHT, `The picture height is at most ${RENDITION_MAX_HEIGHT} pixels`)
            ),
            { required: 'Say how tall the picture is, in pixels' }
          ),
          url: str(
            z
              .string()
              .check(filled('Add the link of this quality'), maxLen(1000))
              .refine(isHttps, 'The link must be an https link'),
            { required: 'Add the link of this quality', transforms: [trim] }
          ),
          size_bytes: num(finite().check(int('The size is a whole number of bytes'), gte(0), lte(TUTORIAL_MAX_BYTES)), { default: 0 }),
        })
      )
    )
    .check(maxItems(MAX_RENDITIONS, `Add at most ${MAX_RENDITIONS} qualities`))
    .refine((list: Rendition[]) => distinct(list.map((item) => item.height)), 'Each quality needs its own picture height')
    .refine((list: Rendition[]) => distinct(list.map((item) => item.label.toLowerCase())), 'Each quality needs its own name')
    .optional()
);
