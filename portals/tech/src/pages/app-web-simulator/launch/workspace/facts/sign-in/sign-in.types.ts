import { z } from 'zod';

export const signInSchema = (messages: { accountRequired: string }) => z.object({ account_id: z.string().min(1, messages.accountRequired) });

export type SignInValues = z.infer<ReturnType<typeof signInSchema>>;

export const BLANK_SIGN_IN: SignInValues = { account_id: '' };
