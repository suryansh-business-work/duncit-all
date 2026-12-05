/**
 * Where a WhatsApp message is in its life, said one way for every record that
 * holds one.
 *
 * Three collections hold sends: `WaMessageLog` (automatic, test, OTP, outreach,
 * automation), `MarketingWaCampaignRecipient` (one row per campaign recipient)
 * and `wa_communications` (OpenWA, and the newer senders). Each speaks its own
 * status words. This file turns each into the one vocabulary below, from what
 * the row actually records — never from a guess.
 *
 * The one rule that matters: SUBMITTED is not SENT and SENT is not DELIVERED.
 * AiSensy answering `success: "true"` only means it accepted the request
 * (SUBMITTED). SENT, DELIVERED and READ exist only when WhatsApp itself said
 * so, through a receipt or AiSensy's own campaign report. A message nobody
 * has heard back about stays SUBMITTED, and after {@link UNKNOWN_AFTER_MS}
 * it says UNKNOWN outright.
 */

export const DELIVERY_STATES = [
  'CREATED',
  'QUEUED',
  'SUBMITTED',
  'SENT',
  'DELIVERED',
  'READ',
  'REPLIED',
  'FAILED',
  'REJECTED',
  'SKIPPED',
  'EXPIRED',
  'UNKNOWN',
] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

/** States nothing more will happen to. */
export const FINAL_STATES: ReadonlySet<DeliveryState> = new Set(['READ', 'REPLIED', 'FAILED', 'REJECTED', 'SKIPPED', 'EXPIRED']);

/** States still waiting to hear from WhatsApp. */
export const PENDING_STATES: ReadonlySet<DeliveryState> = new Set(['CREATED', 'QUEUED', 'SUBMITTED', 'SENT']);

/** How long a submitted message may go unheard of before it says UNKNOWN rather than SUBMITTED. */
export const UNKNOWN_AFTER_MS = 72 * 60 * 60 * 1000;

/** The forward order of a message that is getting through. A receipt never moves it back. */
const PROGRESS: Readonly<Partial<Record<DeliveryState, number>>> = {
  CREATED: 0,
  QUEUED: 1,
  SUBMITTED: 2,
  SENT: 3,
  DELIVERED: 4,
  READ: 5,
  REPLIED: 6,
};

export function progressOf(state: DeliveryState): number {
  return PROGRESS[state] ?? -1;
}

/** The provider status words a receipt or report can carry, as states. Anything else is not a status. */
const PROVIDER_WORDS: Readonly<Record<string, DeliveryState>> = {
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  SEEN: 'READ',
  REPLIED: 'REPLIED',
  FAILED: 'FAILED',
  UNDELIVERED: 'FAILED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
};

/** The state a provider's status word names, or null when it names none. */
export function stateFromProviderWord(word: unknown): DeliveryState | null {
  if (typeof word !== 'string') return null;
  return PROVIDER_WORDS[word.trim().toUpperCase()] ?? null;
}

/** The provider timestamps a row can carry. */
export interface DeliveryStamps {
  wa_sent_at?: Date | null;
  delivered_at?: Date | null;
  read_at?: Date | null;
  replied_at?: Date | null;
  failed_at?: Date | null;
  expired_at?: Date | null;
}

const has = (value: Date | null | undefined): boolean => value instanceof Date;

/** The furthest a message got, from the receipts a row holds. Null when it holds none. */
export function stateFromStamps(stamps: DeliveryStamps): DeliveryState | null {
  if (has(stamps.replied_at)) return 'REPLIED';
  if (has(stamps.read_at)) return 'READ';
  if (has(stamps.delivered_at)) return 'DELIVERED';
  if (has(stamps.expired_at)) return 'EXPIRED';
  if (has(stamps.failed_at)) return 'FAILED';
  if (has(stamps.wa_sent_at)) return 'SENT';
  return null;
}

/** A submitted message's state: what WhatsApp said, else SUBMITTED, else UNKNOWN once it is old. */
function submittedState(stamps: DeliveryStamps, submittedAt: Date | null | undefined, now: Date): DeliveryState {
  const heard = stateFromStamps(stamps);
  if (heard) return heard;
  const at = submittedAt instanceof Date ? submittedAt.getTime() : now.getTime();
  return now.getTime() - at > UNKNOWN_AFTER_MS ? 'UNKNOWN' : 'SUBMITTED';
}

/** A `WaMessageLog` row, as much of it as the state needs. */
export interface MessageLogState extends DeliveryStamps {
  status: string;
  created_at?: Date | null;
}

/**
 * A `WaMessageLog` row's state.
 *
 * Its own `status` stops at the handover: SENT there means AiSensy accepted
 * the request, so it reads as SUBMITTED until a receipt says more. FAILED
 * there is AiSensy refusing the request outright (REJECTED) unless WhatsApp
 * later reported the failure itself.
 */
export function messageLogState(row: MessageLogState, now = new Date()): DeliveryState {
  switch (row.status) {
    case 'SENDING':
      return 'QUEUED';
    case 'SKIPPED':
      return 'SKIPPED';
    case 'FAILED':
      return has(row.failed_at) ? 'FAILED' : 'REJECTED';
    case 'SENT':
      return submittedState(row, row.created_at, now);
    default:
      return 'CREATED';
  }
}

/** A campaign recipient row, as much of it as the state needs. */
export interface RecipientState extends DeliveryStamps {
  status: string;
  /** When AiSensy took it (the handover). WhatsApp's own "sent" is `wa_sent_at`. */
  sent_at?: Date | null;
}

/**
 * A campaign recipient's state.
 *
 * Its `sent_at` is the moment AiSensy accepted the request (the handover), so
 * it is read as the submit time — WhatsApp's own "sent" lives in `wa_sent_at`.
 * A FAILED row with a `failed_at` was refused by WhatsApp after the handover;
 * one without was refused by AiSensy at it.
 */
export function recipientState(row: RecipientState, now = new Date()): DeliveryState {
  switch (row.status) {
    case 'PENDING':
    case 'SENDING':
      return 'QUEUED';
    case 'SKIPPED':
      return 'SKIPPED';
    case 'FAILED':
      // WhatsApp can report a message delivered after it reported it failed: the delivery wins.
      if (has(row.delivered_at) || has(row.read_at) || has(row.replied_at)) return submittedState(row, row.sent_at, now);
      return has(row.failed_at) ? 'FAILED' : 'REJECTED';
    case 'SENT':
      return submittedState(row, row.sent_at, now);
    default:
      return 'CREATED';
  }
}

/** The OpenWA / communication log's own status words, as states. */
const COMMUNICATION_STATES: Readonly<Record<string, DeliveryState>> = {
  QUEUED: 'QUEUED',
  BATCHED: 'QUEUED',
  SENDING: 'QUEUED',
  SUPPRESSED: 'SKIPPED',
  SKIPPED: 'SKIPPED',
  // OpenWA's SENT is WhatsApp's own server acknowledgement, so it is SENT, not SUBMITTED.
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  FAILED: 'FAILED',
};

export function communicationState(status: string): DeliveryState {
  return COMMUNICATION_STATES[status] ?? 'CREATED';
}

/** Whether a receipt saying `next` may change a message that is at `current`. */
export function mayMove(current: DeliveryState, next: DeliveryState): boolean {
  if (current === next) return false;
  // A failure WhatsApp reports only counts while nothing proved it got through.
  if (next === 'FAILED' || next === 'EXPIRED') return progressOf(current) >= 0 && progressOf(current) < progressOf('DELIVERED');
  // A REJECTED or SKIPPED message never left; nothing heard later changes that.
  if (current === 'REJECTED' || current === 'SKIPPED') return false;
  // Proof of delivery outranks a failure heard earlier or out of order.
  if (current === 'FAILED' || current === 'EXPIRED' || current === 'UNKNOWN') return progressOf(next) >= progressOf('DELIVERED');
  return progressOf(next) > progressOf(current);
}
