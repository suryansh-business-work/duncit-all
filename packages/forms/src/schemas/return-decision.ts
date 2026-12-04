import { z } from 'zod';

import type { Translate } from './translate';

/**
 * Approving or rejecting a buyer's Pod Shop return (Partner app → Product
 * returns, and the native Brand Studio's twin). One rule for both surfaces.
 */

/** The longest decision note the server keeps. */
export const DECISION_NOTE_MAX = 2000;

export type ReturnDecision = 'approve' | 'reject';

export interface ReturnDecisionValues {
  note: string;
}

export const returnDecisionDefaults: ReturnDecisionValues = { note: '' };

/** A rejection must say why (the buyer reads it); an approval note is optional. */
export const makeReturnDecisionSchema = (t: Translate, decision: ReturnDecision) => {
  const note = z.string().trim().max(DECISION_NOTE_MAX, t('partners.returns.noteTooLong'));
  return z.object({
    note: decision === 'reject' ? note.min(1, t('partners.returns.rejectNoteRequired')) : note,
  });
};

/** The note the mutation takes: a rejection's reason as typed, an empty approval note as none. */
export function returnDecisionNote(decision: 'reject', values: ReturnDecisionValues): string;
export function returnDecisionNote(decision: ReturnDecision, values: ReturnDecisionValues): string | null;
export function returnDecisionNote(decision: ReturnDecision, values: ReturnDecisionValues): string | null {
  const note = values.note.trim();
  return decision === 'reject' ? note : note || null;
}
