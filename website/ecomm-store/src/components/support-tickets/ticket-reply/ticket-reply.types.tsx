import { z } from 'zod';

import { requiredRule } from '../../../lib/validation';

/** Mirrors `storeReplySupportTicket(message)`, at the length the ticket form allows. */
export const makeTicketReplySchema = (t: (key: string) => string) =>
  z.object({ message: requiredRule(t, 'ecommStore.contact.messageRequired', 2000) });

export type TicketReplyValues = z.infer<ReturnType<typeof makeTicketReplySchema>>;
