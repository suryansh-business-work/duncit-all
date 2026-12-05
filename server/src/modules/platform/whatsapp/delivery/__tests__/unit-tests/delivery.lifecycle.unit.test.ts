/**
 * The one delivery vocabulary every send record is read into. The rule under
 * test throughout: SUBMITTED (AiSensy took it) is not SENT, and SENT is not
 * DELIVERED — those come only from WhatsApp.
 */
import {
  communicationState,
  DELIVERY_STATES,
  FINAL_STATES,
  mayMove,
  messageLogState,
  PENDING_STATES,
  progressOf,
  recipientState,
  stateFromProviderWord,
  stateFromStamps,
  UNKNOWN_AFTER_MS,
  type DeliveryState,
} from '../../delivery.lifecycle';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const HOUR = 3_600_000;

describe('the vocabulary', () => {
  it('has twelve states, final and pending ones never overlapping', () => {
    expect(DELIVERY_STATES).toHaveLength(12);
    for (const state of FINAL_STATES) expect(PENDING_STATES.has(state)).toBe(false);
    expect([...PENDING_STATES]).toEqual(['CREATED', 'QUEUED', 'SUBMITTED', 'SENT']);
  });

  it('orders a message that is getting through, and gives the rest no place in it', () => {
    expect(['CREATED', 'QUEUED', 'SUBMITTED', 'SENT', 'DELIVERED', 'READ', 'REPLIED'].map((state) => progressOf(state as DeliveryState))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const state of ['FAILED', 'REJECTED', 'SKIPPED', 'EXPIRED', 'UNKNOWN'] as const) expect(progressOf(state)).toBe(-1);
  });
});

describe('stateFromProviderWord', () => {
  it.each([
    ['sent', 'SENT'],
    [' Delivered ', 'DELIVERED'],
    ['read', 'READ'],
    ['SEEN', 'READ'],
    ['replied', 'REPLIED'],
    ['failed', 'FAILED'],
    ['undelivered', 'FAILED'],
    ['rejected', 'REJECTED'],
    ['expired', 'EXPIRED'],
  ])('reads %j as %s', (word, state) => {
    expect(stateFromProviderWord(word)).toBe(state);
  });

  it.each([['submitted'], ['queued'], [''], [42], [null], [undefined], [{ status: 'READ' }]])('names no state for %j', (word) => {
    expect(stateFromProviderWord(word)).toBeNull();
  });
});

describe('stateFromStamps', () => {
  it('is the furthest the receipts reached, replies first and a plain send last', () => {
    const at = new Date();
    expect(stateFromStamps({ wa_sent_at: at, delivered_at: at, read_at: at, replied_at: at })).toBe('REPLIED');
    expect(stateFromStamps({ wa_sent_at: at, delivered_at: at, read_at: at })).toBe('READ');
    expect(stateFromStamps({ delivered_at: at, failed_at: at })).toBe('DELIVERED');
    expect(stateFromStamps({ expired_at: at, failed_at: at, wa_sent_at: at })).toBe('EXPIRED');
    expect(stateFromStamps({ failed_at: at, wa_sent_at: at })).toBe('FAILED');
    expect(stateFromStamps({ wa_sent_at: at })).toBe('SENT');
  });

  it('is null for a row that heard nothing, including stamps that are not dates', () => {
    expect(stateFromStamps({})).toBeNull();
    expect(stateFromStamps({ delivered_at: null, read_at: undefined })).toBeNull();
    expect(stateFromStamps({ delivered_at: '2026-12-01' as unknown as Date })).toBeNull();
  });
});

describe('messageLogState', () => {
  it('reads the handover statuses', () => {
    expect(messageLogState({ status: 'SENDING' }, NOW)).toBe('QUEUED');
    expect(messageLogState({ status: 'SKIPPED' }, NOW)).toBe('SKIPPED');
    expect(messageLogState({ status: 'SOMETHING_NEW' }, NOW)).toBe('CREATED');
  });

  it('reads a FAILED row as AiSensy refusing it, unless WhatsApp reported the failure', () => {
    expect(messageLogState({ status: 'FAILED' }, NOW)).toBe('REJECTED');
    expect(messageLogState({ status: 'FAILED', failed_at: ago(HOUR) }, NOW)).toBe('FAILED');
  });

  it('reads SENT as SUBMITTED until WhatsApp says more, and UNKNOWN once it has been silent too long', () => {
    expect(messageLogState({ status: 'SENT', created_at: ago(HOUR) }, NOW)).toBe('SUBMITTED');
    expect(messageLogState({ status: 'SENT', created_at: ago(UNKNOWN_AFTER_MS) }, NOW)).toBe('SUBMITTED');
    expect(messageLogState({ status: 'SENT', created_at: ago(UNKNOWN_AFTER_MS + 1) }, NOW)).toBe('UNKNOWN');
    expect(messageLogState({ status: 'SENT', created_at: ago(UNKNOWN_AFTER_MS + 1), delivered_at: ago(HOUR) }, NOW)).toBe('DELIVERED');
    expect(messageLogState({ status: 'SENT', wa_sent_at: ago(HOUR), created_at: ago(2 * HOUR) }, NOW)).toBe('SENT');
  });

  it('treats a SENT row with no creation time as just submitted', () => {
    expect(messageLogState({ status: 'SENT', created_at: null }, NOW)).toBe('SUBMITTED');
    expect(messageLogState({ status: 'SENT' })).toBe('SUBMITTED');
  });
});

describe('recipientState', () => {
  it('reads the campaign statuses', () => {
    expect(recipientState({ status: 'PENDING' }, NOW)).toBe('QUEUED');
    expect(recipientState({ status: 'SENDING' }, NOW)).toBe('QUEUED');
    expect(recipientState({ status: 'SKIPPED' }, NOW)).toBe('SKIPPED');
    expect(recipientState({ status: 'CANCELLED' }, NOW)).toBe('CREATED');
    expect(recipientState({ status: 'FAILED' }, NOW)).toBe('REJECTED');
    expect(recipientState({ status: 'FAILED', failed_at: ago(HOUR) }, NOW)).toBe('FAILED');
  });

  it('lets a delivery WhatsApp reported after a failure win over the failed status', () => {
    expect(recipientState({ status: 'FAILED', failed_at: ago(HOUR), delivered_at: ago(1) }, NOW)).toBe('DELIVERED');
    expect(recipientState({ status: 'FAILED', failed_at: ago(HOUR), read_at: ago(1) }, NOW)).toBe('READ');
    expect(recipientState({ status: 'FAILED', replied_at: ago(1) }, NOW)).toBe('REPLIED');
  });

  it('reads the handover time from sent_at, not from WhatsApp’s own sent stamp', () => {
    expect(recipientState({ status: 'SENT', sent_at: ago(HOUR) }, NOW)).toBe('SUBMITTED');
    expect(recipientState({ status: 'SENT', sent_at: ago(UNKNOWN_AFTER_MS + 1) }, NOW)).toBe('UNKNOWN');
    expect(recipientState({ status: 'SENT', sent_at: ago(UNKNOWN_AFTER_MS + 1), read_at: ago(HOUR) }, NOW)).toBe('READ');
    expect(recipientState({ status: 'SENT', sent_at: null }, NOW)).toBe('SUBMITTED');
    expect(recipientState({ status: 'SENT' })).toBe('SUBMITTED');
  });
});

describe('communicationState', () => {
  it.each([
    ['QUEUED', 'QUEUED'],
    ['BATCHED', 'QUEUED'],
    ['SENDING', 'QUEUED'],
    ['SUPPRESSED', 'SKIPPED'],
    ['SKIPPED', 'SKIPPED'],
    // OpenWA's SENT is WhatsApp's own server acknowledgement.
    ['SENT', 'SENT'],
    ['DELIVERED', 'DELIVERED'],
    ['READ', 'READ'],
    ['FAILED', 'FAILED'],
    ['WHATEVER', 'CREATED'],
  ])('reads %s as %s', (status, state) => {
    expect(communicationState(status)).toBe(state);
  });
});

describe('mayMove', () => {
  it('never moves to where it already is', () => {
    for (const state of DELIVERY_STATES) expect(mayMove(state, state)).toBe(false);
  });

  it('moves forward, never back', () => {
    expect(mayMove('SUBMITTED', 'SENT')).toBe(true);
    expect(mayMove('SUBMITTED', 'READ')).toBe(true);
    expect(mayMove('READ', 'DELIVERED')).toBe(false);
    expect(mayMove('REPLIED', 'READ')).toBe(false);
  });

  it('takes a failure only while nothing proved delivery', () => {
    for (const current of ['CREATED', 'QUEUED', 'SUBMITTED', 'SENT'] as const) {
      expect(mayMove(current, 'FAILED')).toBe(true);
      expect(mayMove(current, 'EXPIRED')).toBe(true);
    }
    for (const current of ['DELIVERED', 'READ', 'REPLIED', 'REJECTED', 'SKIPPED', 'UNKNOWN'] as const) expect(mayMove(current, 'FAILED')).toBe(false);
    expect(mayMove('FAILED', 'EXPIRED')).toBe(false);
  });

  it('lets nothing heard later change a message that never left', () => {
    for (const next of ['SENT', 'DELIVERED', 'READ', 'REPLIED'] as const) {
      expect(mayMove('REJECTED', next)).toBe(false);
      expect(mayMove('SKIPPED', next)).toBe(false);
    }
  });

  it('lets proof of delivery outrank an earlier failure or silence, and nothing less', () => {
    for (const current of ['FAILED', 'EXPIRED', 'UNKNOWN'] as const) {
      expect(mayMove(current, 'DELIVERED')).toBe(true);
      expect(mayMove(current, 'READ')).toBe(true);
      expect(mayMove(current, 'REPLIED')).toBe(true);
      expect(mayMove(current, 'SENT')).toBe(false);
    }
  });

  it('never takes REJECTED from a receipt', () => {
    expect(mayMove('SUBMITTED', 'REJECTED')).toBe(false);
  });
});
