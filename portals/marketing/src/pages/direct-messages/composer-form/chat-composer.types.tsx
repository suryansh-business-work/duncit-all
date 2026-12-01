import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SendSocialChatMessageInput, SocialChatAttachmentInput, SocialChatAttachmentRule, SocialChatLocationInput } from '../queries';
import type { SocialReplyLanguage, SocialReplyOptions } from '../reply-options-form';

export interface ChatComposerValues {
  text: string;
  attachment: SocialChatAttachmentInput | null;
  location: SocialChatLocationInput | null;
}

/** What a send carries, without the chat it goes into. */
export type ChatContent = Omit<SendSocialChatMessageInput, 'conversation_id'>;

export const blankComposer = (): ChatComposerValues => ({ text: '', attachment: null, location: null });

/** Characters as the networks count them: an emoji is one, not two. */
const tooLong = (text: string, max: number): boolean => [...text.trim()].length > max;

/** Words that fit the network, or a file, or a place; the server checks the same, and Meta's window. */
export const chatComposerSchema = (t: Translate, max: number) =>
  z
    .object({
      text: z.string().refine((text) => !tooLong(text, max), t('marketing.chats.messageTooLong', { vars: { max } })),
      attachment: z.object({ kind: z.enum(['IMAGE', 'VIDEO', 'AUDIO', 'FILE']), url: z.string(), name: z.string() }).nullable(),
      location: z.object({ latitude: z.number(), longitude: z.number(), label: z.string() }).nullable(),
    })
    .superRefine((values, ctx) => {
      if (!values.text.trim() && !values.attachment && !values.location) {
        ctx.addIssue({ code: 'custom', path: ['text'], message: t('marketing.chats.messageRequired') });
      }
    });

export function composerInput({ text, attachment, location }: ChatComposerValues): ChatContent {
  const words = text.trim();
  return { ...(words ? { text: words } : {}), ...(attachment ? { attachment } : {}), ...(location ? { location } : {}) };
}

export interface ChatComposerFormProps {
  /** The longest message the network takes. */
  max: number;
  /** The files it takes; none turns Attach off. */
  rules: readonly SocialChatAttachmentRule[];
  busy: boolean;
  suggesting: boolean;
  /** The language the person writes in; null when their messages do not say. */
  detected: SocialReplyLanguage | null;
  /** The AI's draft for the box, or null when there is none. */
  onSuggest: (options: SocialReplyOptions) => Promise<string | null>;
  /** True when it went out — only then is the box cleared. */
  onSend: (content: ChatContent) => Promise<boolean>;
}
