import { z } from 'zod';
import { makeRules } from '../../../../lib/rules';
import type { Translate } from '../../../../lib/translate';

/** The server takes a message of up to 5000 characters. */
export const REPLY_MAX = 5000;

/** Mirrors `storeAnswerSupportTicket(message)`. */
export const makeTicketReplySchema = (t: Translate) => z.object({ message: makeRules(t).requiredText(REPLY_MAX) });

export type TicketReplyValues = z.infer<ReturnType<typeof makeTicketReplySchema>>;
