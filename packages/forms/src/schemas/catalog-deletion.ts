import { z } from 'zod';

import type { Translate } from './translate';

/**
 * A deletion request for a LIVE brand or product (Partner app and the native
 * Brand Studio): what happens to running orders, the day it runs and why.
 */

/** The longest reason the server keeps. */
export const DELETION_REASON_MAX = 1000;

/** What happens to running orders — the two choices the partner picks between. */
export const DELETION_MODES = ['WAIT_FOR_ORDERS', 'CANCEL_AND_REFUND'] as const;

export type DeletionMode = (typeof DELETION_MODES)[number];

export interface DeletionRequestValues {
  mode: DeletionMode;
  /** yyyy-MM-dd inside the preview's window. */
  scheduled_for: string;
  reason: string;
}

/** The date must fall in the window the server allows (yyyy-MM-dd strings compare in date order). */
export const makeDeletionRequestSchema = (t: Translate, earliest: string, latest: string) =>
  z.object({
    mode: z.enum(DELETION_MODES),
    scheduled_for: z
      .string()
      .min(1, t('partners.deletionRequest.dateRequired'))
      .refine((day) => day >= earliest && day <= latest, t('partners.deletionRequest.dateOutOfWindow')),
    reason: z.string().trim().max(DELETION_REASON_MAX, t('partners.deletionRequest.reasonTooLong')),
  });

/** The date field's hint: the window the server allows, in the app's own date format. */
export const deletionDateHint = (
  t: Translate,
  window: { earliest: string; latest: string },
  formatDate: (day: string) => string,
): string =>
  t('partners.deletionRequest.dateHint', {
    vars: { earliest: formatDate(window.earliest), latest: formatDate(window.latest) },
  });

/** The form opens on the gentler choice and the first day allowed. */
export const deletionDefaults = (window: { earliest: string }): DeletionRequestValues => ({
  mode: 'WAIT_FOR_ORDERS',
  scheduled_for: window.earliest,
  reason: '',
});

/** The `requestCatalogDeletion` input for one brand or product; a blank reason is sent as none. */
export const toDeletionRequestInput = <K extends string>(
  target: { kind: K; id: string },
  values: DeletionRequestValues,
) => ({
  kind: target.kind,
  target_id: target.id,
  mode: values.mode,
  scheduled_for: values.scheduled_for,
  reason: values.reason.trim() || null,
});
