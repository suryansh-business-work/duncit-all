import type { MockedResponse } from '@apollo/client/testing';
import { POD_REVOKE_PREVIEW, REVOKE_POD_CANCELLATION, type PodRevokePreview, type PodRevokeRefund, type PodRevokeSlot } from '../queries';

export const refund = (over: Partial<PodRevokeRefund> = {}): PodRevokeRefund => ({
  payment_id: 'pay-1',
  user_id: 'u-1',
  user_name: 'Ananya Iyer',
  user_email: 'ananya@example.com',
  amount: 1250,
  currency_symbol: '₹',
  state: 'PAID',
  ...over,
});

export const slot = (over: Partial<PodRevokeSlot> = {}): PodRevokeSlot => ({
  id: 'slot-new',
  start_at: '2099-01-01T08:30:00.000Z',
  end_at: '2099-01-01T11:30:00.000Z',
  price: 0,
  space_label: 'Lawn',
  ...over,
});

/** A cancelled pod whose own slot comes back and nothing blocks the reopen. */
export const preview = (over: Partial<PodRevokePreview> = {}): PodRevokePreview => ({
  pod_id: 'pod-1',
  pod_title: 'Sunday Chess',
  pod_date_time: '2099-01-01T09:00:00.000Z',
  pod_end_date_time: '2099-01-01T11:00:00.000Z',
  is_cancelled: true,
  can_revoke: true,
  blocked_reason: null,
  blocked_reasons: [],
  cancel_reason: 'Cancelled automatically — fewer than 7 paid guests by the booking cutoff',
  cancelled_at: '2098-12-31T08:00:00.000Z',
  loss_total: 1250,
  held_total: 400,
  currency_symbol: '₹',
  refunds: [refund(), refund({ payment_id: 'pay-2', user_name: '', user_email: 'ben@example.com', amount: 400, state: 'HELD' })],
  slot_state: 'RECLAIMABLE',
  requires_replacement_slot: false,
  replacement_error: null,
  replacement_options: [],
  needs_venue_approval: false,
  voided_booking_count: 0,
  paid_guests: 0,
  min_paid_guests: 0,
  next_cutoff_at: null,
  auto_cancel_risk: false,
  inventory_shortfalls: [],
  ...over,
});

/** The pod's own slot was deleted: the reopen waits on a replacement. */
export const needsReplacement = (over: Partial<PodRevokePreview> = {}) =>
  preview({
    can_revoke: false,
    blocked_reason: 'REPLACEMENT_SLOT_REQUIRED',
    blocked_reasons: ['REPLACEMENT_SLOT_REQUIRED'],
    slot_state: 'MISSING',
    requires_replacement_slot: true,
    replacement_options: [slot()],
    ...over,
  });

export const previewMock = (data: PodRevokePreview, slotId: string | null = null): MockedResponse => ({
  request: { query: POD_REVOKE_PREVIEW, variables: { id: 'pod-1', slot: slotId } },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      podRevokePreview: {
        __typename: 'PodRevokePreview',
        ...data,
        refunds: data.refunds.map((r) => ({ __typename: 'PodRevokeRefund', ...r })),
        replacement_options: data.replacement_options.map((s) => ({ __typename: 'PodRevokeSlot', ...s })),
        inventory_shortfalls: data.inventory_shortfalls.map((s) => ({ __typename: 'PodRevokeInventoryShortfall', ...s })),
      },
    },
  },
});

export const revokeMock = (slotId: string | null, error?: Error): MockedResponse => ({
  request: { query: REVOKE_POD_CANCELLATION, variables: { id: 'pod-1', slot: slotId } },
  ...(error
    ? { error }
    : {
        result: {
          data: {
            revokePodCancellation: {
              __typename: 'Pod',
              id: 'pod-1',
              is_active: true,
              is_deleted: false,
              deleted_at: null,
              venue_approval_status: 'APPROVED',
            },
          },
        },
      }),
});
