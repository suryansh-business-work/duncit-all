import {
  NOTETAKER_LANGUAGES,
  notetakerScheduleDefaults,
  type NotetakerLanguage,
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

/** The language choices, worded as the portal words them (literal keys for the localization gate). */
const LANGUAGE_LABEL: Record<NotetakerLanguage, (t: Translate) => string> = {
  auto: (t) => t('notetaker.language.auto'),
  mixed: (t) => t('notetaker.language.mixed'),
  hi: (t) => t('notetaker.language.hi'),
  en: (t) => t('notetaker.language.en'),
  ta: (t) => t('notetaker.language.ta'),
  te: (t) => t('notetaker.language.te'),
  bn: (t) => t('notetaker.language.bn'),
  mr: (t) => t('notetaker.language.mr'),
  gu: (t) => t('notetaker.language.gu'),
  kn: (t) => t('notetaker.language.kn'),
  ml: (t) => t('notetaker.language.ml'),
  pa: (t) => t('notetaker.language.pa'),
  ur: (t) => t('notetaker.language.ur'),
};

export const languageOptions = (t: Translate) =>
  NOTETAKER_LANGUAGES.map((value) => ({ value, label: LANGUAGE_LABEL[value](t) }));
