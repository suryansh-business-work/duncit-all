import { inSequence } from '@utils/in-sequence';
import { EMAILS_IN_TEXT, PHONES_IN_TEXT } from '@utils/regex';
import { emailKey, phoneKey } from '../leads/marketingLead.keys';
import { SocialConversationModel, SocialMessageModel } from './social.conversation.model';

/**
 * The emails and phone numbers a person writes in a chat, kept on the
 * conversation as the keys leads are matched by (marketingLead.keys.ts), so a
 * CRM lead or a user with the same phone or email shows the chat.
 */
const PHONE_KEY_DIGITS = 10;

export function contactsIn(text: string): { emails: string[]; phones: string[] } {
  const emails = [...text.matchAll(EMAILS_IN_TEXT)].map(([found]) => emailKey(found)).filter(Boolean);
  const phones = [...text.matchAll(PHONES_IN_TEXT)].map(([found]) => phoneKey(found)).filter((key) => key.length === PHONE_KEY_DIGITS);
  return { emails: [...new Set(emails)], phones: [...new Set(phones)] };
}

export async function rememberContacts(conversationId: string, text: string): Promise<void> {
  const { emails, phones } = contactsIn(text);
  if (emails.length === 0 && phones.length === 0) return;
  await SocialConversationModel.updateOne({ _id: conversationId }, { $addToSet: { contact_emails: { $each: emails }, contact_phones: { $each: phones } } });
}

/**
 * Read the contacts out of the messages stored before this existed. Runs at
 * boot; a conversation it has been through has the field, so once every one
 * has, it finds nothing to do.
 */
export async function migrateChatContacts(): Promise<number> {
  const waiting = await SocialConversationModel.find({ contact_phones: { $exists: false } }).select('_id').lean();
  await inSequence(waiting, async ({ _id }) => {
    const messages = await SocialMessageModel.find({ conversation_id: String(_id), direction: 'IN' }).select('text').lean();
    const found = contactsIn(messages.map((message) => message.text).join('\n'));
    await SocialConversationModel.updateOne({ _id }, { $set: { contact_emails: found.emails, contact_phones: found.phones } });
  });
  return waiting.length;
}
