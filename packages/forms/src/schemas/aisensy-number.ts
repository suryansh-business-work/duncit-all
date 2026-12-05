import { isAisensyProjectId, isPhoneE164 } from '@duncit/regex';
import { z } from 'zod';

import type { Translate } from './translate';

/** The server's own limits (`saveAisensyAccount` in server/src/modules/platform/aisensy/aisensy.accounts.ts). */
export const AISENSY_NUMBER_LIMITS = { labelMax: 60 } as const;

/** What a person may type between the digits of a number. */
const SEPARATORS = new Set([' ', '-', '(', ')', '.', '+']);

const digitsOf = (value: string): string => [...value].filter((char) => !SEPARATORS.has(char)).join('');

/**
 * Agents › AiSensy › Numbers: add or edit one AiSensy number. A name is required; the phone is optional
 * and given back as its digits with the country code; the Project ID, when given, is the 24 hex characters
 * of the AiSensy dashboard URL. The two keys are write-only: blank keeps the stored one. The server checks
 * every value again and has the last word.
 */
export const makeAisensyNumberSchema = (t: Translate) =>
  z.object({
    label: z
      .string()
      .trim()
      .min(1, t('agents.whatsappBots.numberForm.labelRequired'))
      .max(AISENSY_NUMBER_LIMITS.labelMax, t('agents.whatsappBots.numberForm.labelMax', { vars: { max: AISENSY_NUMBER_LIMITS.labelMax } })),
    phone: z
      .string()
      .trim()
      .transform(digitsOf)
      .refine((digits) => digits === '' || isPhoneE164(`+${digits}`), t('agents.whatsappBots.numberForm.phoneInvalid')),
    project_id: z
      .string()
      .trim()
      .refine((value) => value === '' || isAisensyProjectId(value), t('agents.whatsappBots.numberForm.projectIdInvalid')),
    project_api_key: z.string().trim(),
    api_key: z.string().trim(),
  });

export type AisensyNumberValues = z.infer<ReturnType<typeof makeAisensyNumberSchema>>;

/** A new number: every field empty. */
export const aisensyNumberDefaults: AisensyNumberValues = { label: '', phone: '', project_id: '', project_api_key: '', api_key: '' };

/** The stored number the edit form opens on. Keys are never returned, so their boxes start empty. */
export const aisensyNumberValuesOf = (number: { label: string; phone: string; project_id: string }): AisensyNumberValues => ({
  label: number.label,
  phone: number.phone,
  project_id: number.project_id,
  project_api_key: '',
  api_key: '',
});

/** What a save sends: a blank key as null, so the server keeps the stored one. */
export const toSaveAisensyNumberInput = (values: AisensyNumberValues, key?: string | null) => ({
  ...(key ? { key } : {}),
  label: values.label,
  phone: values.phone,
  project_id: values.project_id,
  project_api_key: values.project_api_key || null,
  api_key: values.api_key || null,
});
