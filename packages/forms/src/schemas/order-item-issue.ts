import { z } from 'zod';
import {
  ORDER_ITEM_ISSUE_DESCRIPTION_MAX,
  ORDER_ITEM_ISSUE_DESCRIPTION_MIN,
  ORDER_ITEM_ISSUE_PHOTOS_MAX,
  ORDER_ITEM_ISSUE_TYPES,
} from '@duncit/utils';

import type { Translate } from './translate';

/**
 * The "Report a problem with this item" form: what is wrong, in words, with
 * photos. One schema for mWeb and the native app; the server refuses the same.
 */
export const makeOrderItemIssueSchema = (t: Translate) =>
  z.object({
    issue_type: z
      .string()
      .refine((value) => (ORDER_ITEM_ISSUE_TYPES as readonly string[]).includes(value), t('mweb.itemIssue.errorPickType')),
    description: z
      .string()
      .trim()
      .min(ORDER_ITEM_ISSUE_DESCRIPTION_MIN, t('mweb.itemIssue.errorDescriptionShort', { vars: { min: ORDER_ITEM_ISSUE_DESCRIPTION_MIN } }))
      .max(ORDER_ITEM_ISSUE_DESCRIPTION_MAX, t('mweb.itemIssue.errorDescriptionLong', { vars: { max: ORDER_ITEM_ISSUE_DESCRIPTION_MAX } })),
    photos: z
      .array(z.string())
      .min(1, t('mweb.itemIssue.errorPhotoRequired'))
      .max(ORDER_ITEM_ISSUE_PHOTOS_MAX, t('mweb.itemIssue.errorTooManyPhotos', { vars: { max: ORDER_ITEM_ISSUE_PHOTOS_MAX } })),
  });
