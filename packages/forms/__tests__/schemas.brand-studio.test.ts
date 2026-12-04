import { describe, expect, it } from 'vitest';

import {
  DELETION_REASON_MAX,
  deletionDateHint,
  deletionDefaults,
  makeDeletionRequestSchema,
  toDeletionRequestInput,
} from '../src/schemas/catalog-deletion';
import {
  DECISION_NOTE_MAX,
  makeReturnDecisionSchema,
  returnDecisionDefaults,
  returnDecisionNote,
} from '../src/schemas/return-decision';

/** Messages come back as their keys, so a rule is asserted by WHICH one fired. */
const t = (key: string) => key;

const messagesOf = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => issue.message);

describe('a return decision', () => {
  it('needs a reason to reject, but none to approve', () => {
    expect(messagesOf(makeReturnDecisionSchema(t, 'reject').safeParse(returnDecisionDefaults))).toEqual([
      'partners.returns.rejectNoteRequired',
    ]);
    expect(makeReturnDecisionSchema(t, 'approve').safeParse(returnDecisionDefaults).success).toBe(true);
  });

  it('refuses a note longer than the server keeps', () => {
    const long = { note: 'x'.repeat(DECISION_NOTE_MAX + 1) };
    expect(messagesOf(makeReturnDecisionSchema(t, 'approve').safeParse(long))).toEqual(['partners.returns.noteTooLong']);
  });

  it('sends a rejection’s reason trimmed, and a blank approval note as none', () => {
    expect(returnDecisionNote('reject', { note: '  Worn  ' })).toBe('Worn');
    expect(returnDecisionNote('approve', { note: '   ' })).toBeNull();
    expect(returnDecisionNote('approve', { note: ' Refunding ' })).toBe('Refunding');
  });
});

describe('a deletion request', () => {
  it('hints the window in the app date format', () => {
    const withVars = (key: string, options?: { vars?: Record<string, string | number> }) =>
      `${key} ${JSON.stringify(options?.vars)}`;
    expect(deletionDateHint(withVars, { earliest: '2026-12-10', latest: '2027-01-09' }, (day) => `on ${day}`)).toBe(
      'partners.deletionRequest.dateHint {"earliest":"on 2026-12-10","latest":"on 2027-01-09"}',
    );
  });

  const window = { earliest: '2026-12-10', latest: '2027-01-10' };
  const schema = makeDeletionRequestSchema(t, window.earliest, window.latest);

  it('opens on waiting for orders and the first day allowed', () => {
    expect(deletionDefaults(window)).toEqual({ mode: 'WAIT_FOR_ORDERS', scheduled_for: '2026-12-10', reason: '' });
    expect(schema.safeParse(deletionDefaults(window)).success).toBe(true);
  });

  it('needs a day, inside the window, edges included', () => {
    const base = deletionDefaults(window);
    expect(messagesOf(schema.safeParse({ ...base, scheduled_for: '' }))).toContain('partners.deletionRequest.dateRequired');
    expect(messagesOf(schema.safeParse({ ...base, scheduled_for: '2026-12-09' }))).toEqual(['partners.deletionRequest.dateOutOfWindow']);
    expect(messagesOf(schema.safeParse({ ...base, scheduled_for: '2027-01-11' }))).toEqual(['partners.deletionRequest.dateOutOfWindow']);
    expect(schema.safeParse({ ...base, scheduled_for: '2027-01-10' }).success).toBe(true);
  });

  it('refuses an unknown mode and a reason longer than the server keeps', () => {
    const base = deletionDefaults(window);
    expect(schema.safeParse({ ...base, mode: 'DELETE_NOW' }).success).toBe(false);
    expect(messagesOf(schema.safeParse({ ...base, reason: 'x'.repeat(DELETION_REASON_MAX + 1) }))).toEqual([
      'partners.deletionRequest.reasonTooLong',
    ]);
  });

  it('sends the target, mode and day, with a blank reason as none', () => {
    const values = { mode: 'CANCEL_AND_REFUND' as const, scheduled_for: '2026-12-15', reason: '   ' };
    expect(toDeletionRequestInput({ kind: 'BRAND', id: 'b1' }, values)).toEqual({
      kind: 'BRAND',
      target_id: 'b1',
      mode: 'CANCEL_AND_REFUND',
      scheduled_for: '2026-12-15',
      reason: null,
    });
    expect(toDeletionRequestInput({ kind: 'PRODUCT', id: 'p1' }, { ...values, reason: ' Discontinued ' }).reason).toBe('Discontinued');
  });
});
