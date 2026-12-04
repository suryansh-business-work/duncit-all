import type { WaGroupFormMessages } from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/**
 * Running a WhatsApp group — the rules the portal panel checks
 * (@duncit/forms/schemas), worded with the same marketing.waHub.* copy.
 */
export {
  makeWaGroupCreateSchema,
  makeWaGroupPhonesSchema,
  makeWaGroupPostSchema,
  makeWaGroupSingleSchema,
  waGroupPhonesOf,
  type WaGroupCreateValues,
  type WaGroupPostValues,
  type WaGroupSingleKind,
  type WaGroupSingleValues,
} from '@duncit/forms/schemas';

export const waGroupMessages = (t: Translate): WaGroupFormMessages => ({
  required: t('marketing.waHub.formRequired'),
  tooLong: (max: number) => t('marketing.waHub.formTooLong', { vars: { max } }),
  https: t('marketing.waHub.formHttps'),
  phones: t('marketing.waHub.formPhones'),
});

/** What can be done to the people typed in: the four buttons under the numbers. */
export type WaGroupPeopleAction = 'add' | 'remove' | 'promote' | 'demote';
