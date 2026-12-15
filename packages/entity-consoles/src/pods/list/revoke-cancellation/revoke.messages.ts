import { formatDateTime } from '@duncit/datetime';
import type { Translate } from '@duncit/shell';
import type { PodRevokeBlockedReason, PodRevokePreview } from './queries';

/** Why the pod cannot be reopened yet, in words — every word is the server's reason, never this file's arithmetic. */
export function blockedMessage(preview: PodRevokePreview, reason: PodRevokeBlockedReason, t: Translate): string {
  switch (reason) {
    case 'POD_DATE_PASSED':
      return t('admin.pods.revokeBlockedPast', {
        vars: { when: preview.pod_date_time ? formatDateTime(preview.pod_date_time) : '' },
      });
    case 'REPLACEMENT_SLOT_REQUIRED':
      return t('admin.pods.revokeReplacementRequired');
    case 'REPLACEMENT_SLOT_INVALID':
      return t('admin.pods.revokeBlockedReplacement', { vars: { reason: preview.replacement_error ?? '' } });
    case 'INVENTORY_SHORT':
      return t('admin.pods.revokeBlockedInventory', {
        vars: { products: preview.inventory_shortfalls.map((s) => s.product_name).join(', ') },
      });
    case 'BELOW_MINIMUM_AFTER_CUTOFF':
      return t('admin.pods.revokeBlockedBelowMinimum', {
        vars: { paid: String(preview.paid_guests), min: String(preview.min_paid_guests) },
      });
    default:
      return t('admin.pods.revokeBlockedNotCancelled');
  }
}

/** The first thing the dialog itself cannot fix, or null. A missing replacement
 * slot is not one: the dialog is where the admin picks it. */
export const blockingReason = (preview: PodRevokePreview | null): PodRevokeBlockedReason | null =>
  preview?.blocked_reasons.find((r) => r !== 'REPLACEMENT_SLOT_REQUIRED') ?? null;
