import { z } from 'zod';
import { text, type RuleMessages } from '../../settings/forms/rules';

/** Why an account ends. It stays on the account's record. */
export const revokeSchema = (m: RuleMessages) => z.object({ reason: text(m, 4, 300) });

export type RevokeForm = z.infer<ReturnType<typeof revokeSchema>>;

export const BLANK_REVOKE: RevokeForm = { reason: '' };
