import {
  NOTETAKER_LANGUAGES,
  notetakerScheduleDefaults,
  type NotetakerScheduleValues,
} from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/**
 * Send the note taker — the CRM portal's schedule dialog, with the same rules:
 * the shared schema (@duncit/forms/schemas `makeNotetakerScheduleSchema`)
 * and its input builder `toNotetakerScheduleInput`.
 */
export {
  makeNotetakerScheduleSchema,
  toNotetakerScheduleInput,
  type NotetakerScheduleValues,
} from '@duncit/forms/schemas';

/** Join now opens the form on "now"; Schedule on "at a time". */
export const scheduleDefaults = (joinNow: boolean): NotetakerScheduleValues => ({
  ...notetakerScheduleDefaults,
  when: joinNow ? 'now' : 'later',
});

/** The language choices, worded as the portal words them. */
export const languageOptions = (t: Translate) =>
  NOTETAKER_LANGUAGES.map((value) => ({ value, label: t(`notetaker.language.${value}`) }));
