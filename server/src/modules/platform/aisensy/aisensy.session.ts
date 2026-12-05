import { GraphQLError } from 'graphql';
import { isWhatsappDestination } from '@utils/phone';
import { projectRequest, type AisensyAccountKey } from './aisensy.project';
import { messageIdOf } from './aisensy.logs.ops';

/**
 * A session message: free text to someone who wrote to the number in the last 24
 * hours (Meta's customer-service window). Outside that window WhatsApp only
 * accepts an approved template, and AiSensy refuses the send — the caller keeps
 * that refusal as the step's reason rather than retrying.
 *
 * The wire shape is AiSensy's Project API "Send Message"
 * (aisensy.stoplight.io/docs/project-api, `POST /messages`), which mirrors
 * Meta's Cloud API: `{to, type: "text", recipient_type: "individual",
 * text: {body}}` answered by `{messages: [{id}]}`.
 */
export const SESSION_TEXT_LIMIT = 4096;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/**
 * The message id out of the answer, whichever of the two shapes AiSensy used.
 * The rule lives with the API log, which records the same id for every send.
 */
export const sessionMessageId = messageIdOf;

export async function sendSessionText(account: AisensyAccountKey, to: string, body: string): Promise<string> {
  const destination = to.replace(/^\+/, '');
  if (!isWhatsappDestination(destination)) throw badInput('The contact has no valid WhatsApp number');
  const text = body.trim();
  if (!text) throw badInput('The reply came out empty');
  if (text.length > SESSION_TEXT_LIMIT) throw badInput(`A WhatsApp message takes up to ${SESSION_TEXT_LIMIT} characters`);
  const answer = await projectRequest(
    'messages',
    { to: destination, type: 'text', recipient_type: 'individual', text: { body: text } },
    undefined,
    account
  );
  return sessionMessageId(answer);
}
