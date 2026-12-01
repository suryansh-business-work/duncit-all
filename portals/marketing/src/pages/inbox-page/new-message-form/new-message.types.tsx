import { z } from 'zod';
import { isSocialHandle } from '@duncit/regex';
import type { Translate } from '@duncit/shell';
import type { SocialPlatform } from '../../social-accounts-page/queries';
import { DM_MAX_LENGTH } from '../copy';
import type { InboxAccount } from '../queries';

export interface NewMessageFormValues {
  account_id: string;
  recipient: string;
  text: string;
}

const LIMITS: Readonly<Partial<Record<SocialPlatform, number>>> = DM_MAX_LENGTH;

/** Only Instagram and Facebook take direct messages from here, and only from an account that is connected with the messaging permission. */
export const messagingAccounts = (accounts: readonly InboxAccount[]): InboxAccount[] =>
  accounts.filter((account) => LIMITS[account.platform] !== undefined && account.status !== 'EXPIRED' && account.messaging_missing_permission === null);

export const blankNewMessageValues = (accounts: readonly InboxAccount[]): NewMessageFormValues => ({
  account_id: accounts[0]?.id ?? '',
  recipient: '',
  text: '',
});

/** The longest message the chosen account's network takes; Instagram's (the stricter) until one is chosen. */
export const newMessageMax = (accounts: readonly InboxAccount[], accountId: string): number => {
  const platform = accounts.find((account) => account.id === accountId)?.platform ?? 'INSTAGRAM';
  return LIMITS[platform] ?? DM_MAX_LENGTH.INSTAGRAM;
};

/** Characters as the networks count them: an emoji is one, not two. */
export const messageLength = (text: string): number => [...text.trim()].length;

/**
 * Digits (the person's scoped ID) or a handle, with or without its `@` — the
 * server tells the two apart. A blank one is left to the required message.
 */
const isRecipient = (value: string): boolean => value === '' || isSocialHandle(value.startsWith('@') ? value.slice(1) : value);

/** An account, someone to write to, and words that fit the account's network. The server checks the same, and the messaging window. */
export const newMessageSchema = (t: Translate, accounts: readonly InboxAccount[]) =>
  z
    .object({
      account_id: z.string().min(1, t('marketing.inbox.newMessageAccountRequired')),
      recipient: z
        .string()
        .trim()
        .min(1, t('marketing.inbox.newMessageRecipientRequired'))
        .refine(isRecipient, t('marketing.inbox.newMessageRecipientInvalid')),
      text: z.string().trim().min(1, t('marketing.inbox.newMessageTextRequired')),
    })
    .superRefine((values, ctx) => {
      const max = newMessageMax(accounts, values.account_id);
      if (messageLength(values.text) > max) {
        ctx.addIssue({ code: 'custom', path: ['text'], message: t('marketing.inbox.newMessageTooLong', { vars: { max } }) });
      }
    });

/** Someone the network takes no first message to from here: their own page, for the account and person that send named. */
export interface StrangerPage extends Pick<NewMessageFormValues, 'account_id' | 'recipient'> {
  url: string;
}

export interface NewMessageFormProps {
  /** The accounts that can send (messagingAccounts); none shows why and turns Send off. */
  accounts: readonly InboxAccount[];
  busy: boolean;
  /** The server's refusal, shown in the form until the next send. */
  serverError: string | null;
  /** Set with a refusal to message a stranger: the form offers their page while it still names them. */
  strangerPage?: StrangerPage | null;
  /** True when the message went out — only then is the form cleared. `allow_placeholders` is the sender saying the brackets in it are meant. */
  onSubmit: (values: NewMessageFormValues & { allow_placeholders?: boolean }) => Promise<boolean>;
  onCancel: () => void;
}
