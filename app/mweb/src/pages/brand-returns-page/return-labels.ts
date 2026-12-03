import type { FulfilmentTone } from '@duncit/utils';

/**
 * The Partner app's words and chip tones for a return, its pickup and its
 * refund (`partners.returns.*`), keyed by the server's status. A status this
 * app does not know yet reads as the neutral "cancelled" words, never blank.
 * Native twin: components/brand-returns/return-labels.
 */

interface Label {
  key: string;
  tone: FulfilmentTone;
}

const CANCELLED: Label = { key: 'partners.returns.status.cancelled', tone: 'neutral' };

const RETURN_STATUS: Readonly<Record<string, Label>> = {
  REQUESTED: { key: 'partners.returns.status.requested', tone: 'pending' },
  APPROVED: { key: 'partners.returns.status.approved', tone: 'moving' },
  PICKUP_SCHEDULED: { key: 'partners.returns.status.pickupScheduled', tone: 'moving' },
  RECEIVED: { key: 'partners.returns.status.received', tone: 'moving' },
  REFUNDED: { key: 'partners.returns.status.refunded', tone: 'done' },
  REJECTED: { key: 'partners.returns.status.rejected', tone: 'failed' },
  CANCELLED,
};

const PICKUP_STATE: Readonly<Record<string, string>> = {
  BOOKED: 'partners.returns.pickupState.booked',
  PICKUP_SCHEDULED: 'partners.returns.pickupState.scheduled',
  IN_TRANSIT: 'partners.returns.pickupState.inTransit',
  DELIVERED: 'partners.returns.pickupState.delivered',
  CANCELLED: 'partners.returns.pickupState.cancelled',
  FAILED: 'partners.returns.pickupState.failed',
};

const REFUND_STATE: Readonly<Record<string, string>> = {
  PENDING: 'partners.returns.refundState.pending',
  PROCESSED: 'partners.returns.refundState.processed',
  RECORDED: 'partners.returns.refundState.recorded',
  FAILED: 'partners.returns.refundState.failed',
};

export const returnStatus = (status: string): Label => RETURN_STATUS[status] ?? CANCELLED;

export const pickupStateKey = (state: string): string => PICKUP_STATE[state] ?? 'partners.returns.pickupState.none';

export const refundStateKey = (status: string): string => REFUND_STATE[status] ?? 'partners.returns.refundState.none';
