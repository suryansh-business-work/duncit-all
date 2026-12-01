import { z } from 'zod';
import { TIME_OF_DAY_PATTERN } from '@duncit/forms';
import type { Translate } from '@duncit/shell';

/** A whole number inside its bounds. An emptied box is no number: read as 0 it would be a setting nobody chose. */
export const wholeNumber = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.preprocess(
    (typed) => (typed === '' ? Number.NaN : typed),
    z.coerce
      .number(t('marketing.socialSettings.wholeNumber'))
      .int(t('marketing.socialSettings.wholeNumber'))
      .min(min, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
      .max(max, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
  );

/** A time nobody reads (any hour will do) may have been left empty; the server still takes a time. */
export const timeOrMidnight = (time: string): string => (TIME_OF_DAY_PATTERN.test(time) ? time : '00:00');
