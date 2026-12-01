import { useMemo } from 'react';

import {
  useEmailStatuses,
  type EmailStatuses,
} from '@/screens/lead/tabs/contacts/useEmailStatuses';
import type { LeadListRow } from './listKinds';

/** The server answers at most this many addresses per lookup. */
export const EMAIL_LOOKUP_LIMIT = 200;

/** The primary email of the newest rows read, as many as one lookup takes. */
export const recentEmails = (rows: readonly LeadListRow[]): string[] =>
  rows.slice(-EMAIL_LOOKUP_LIMIT).map((row) => row.contacts[0]?.email ?? '');

/**
 * The verification status of the listed leads' emails: one lookup per page
 * read. Earlier answers are kept, so a long list never asks for more than the
 * server allows. `on` is false while the cards show no email.
 */
export function useListEmailStatuses(rows: readonly LeadListRow[], on: boolean): EmailStatuses {
  const emails = useMemo(() => (on ? recentEmails(rows) : []), [rows, on]);
  const { get, verify, error } = useEmailStatuses(emails);
  // One object while nothing changed, so the memoised cards do not redraw.
  return useMemo(() => ({ get, verify, error }), [get, verify, error]);
}
