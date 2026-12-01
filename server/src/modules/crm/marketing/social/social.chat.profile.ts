import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { importUploadFromUrl } from '@modules/platform/uploadedFile/uploadedFile.import';
import { inSequence } from '@utils/in-sequence';
import { isTrustedMediaUrl } from '@utils/url';
import { READERS } from './providers';
import { chatPerson } from './providers/messaging';
import { SocialConversationModel, type SocialConversationDoc } from './social.conversation.model';
import { messagingAccount, sendFailure } from './social.dm.send';
import { freshHandle } from './social.sync';

/**
 * Who a chat is with: the name, username and picture the network gives for a
 * person who wrote to us. A network's own picture address stops working after
 * a few days, so the picture is copied into our media store and that copy is
 * what the chat shows. Asked for soon after a chat starts, again once a week
 * while the person keeps writing, and when a marketer presses Refresh.
 */
const COMPONENT = 'social-chat-profile';
const WEEK_MS = 7 * 86_400_000;
const PER_PASS = 20;
const FOLDER = '/social/chat-people';

/** The network's picture kept in our own store; the one shown before when the copy fails. */
async function keptPicture(conversation: SocialConversationDoc, pictureUrl: string): Promise<string> {
  const before = conversation.participant.avatar_url;
  if (!pictureUrl || isTrustedMediaUrl(pictureUrl)) return pictureUrl || before;
  try {
    const stored = await importUploadFromUrl({
      url: pictureUrl,
      folder: FOLDER,
      fileName: `${conversation.platform.toLowerCase()}-${conversation.participant.external_id}`,
      userId: '',
      meta: { surface: 'SYSTEM', origin: COMPONENT },
    });
    return stored.public_url ?? before;
  } catch (error) {
    logs.server.warn(COMPONENT, 'picture', { error, conversation_id: String(conversation._id), msg: 'the picture could not be copied' });
    return before || pictureUrl;
  }
}

/** Ask the network who this is and keep the answer. What it does not say is left as it was. */
async function refresh(conversation: SocialConversationDoc): Promise<void> {
  const { account, creds } = await messagingAccount(conversation.account_id);
  const handle = await freshHandle(account, READERS[account.platform], creds);
  const profile = await chatPerson(handle, conversation.participant.external_id, creds);
  const picture = await keptPicture(conversation, profile.avatar_url);
  const known = Object.entries({ username: profile.username, name: profile.name, avatar_url: picture }).filter(([, value]) => value);
  await SocialConversationModel.updateOne(
    { _id: conversation._id },
    { $set: { ...Object.fromEntries(known.map(([field, value]) => [`participant.${field}`, value])), 'participant.profile_checked_at': new Date() } }
  );
}

/** One chat of the scheduled pass. Marked as asked first, so a person the network will not name is not asked about every minute. */
async function refreshInPass(conversation: SocialConversationDoc): Promise<boolean> {
  await SocialConversationModel.updateOne({ _id: conversation._id }, { $set: { 'participant.profile_checked_at': new Date() } });
  try {
    await refresh(conversation);
    return true;
  } catch (error) {
    logs.server.warn(COMPONENT, 'refresh', { error, conversation_id: String(conversation._id) });
    return false;
  }
}

/** The chats whose person was never asked about, or was a week ago and has written since, latest first. */
export async function refreshProfiles(now = Date.now()): Promise<number> {
  const weekAgo = new Date(now - WEEK_MS);
  const waiting = await SocialConversationModel.find({
    $or: [{ 'participant.profile_checked_at': null }, { 'participant.profile_checked_at': { $lt: weekAgo }, last_inbound_at: { $gte: weekAgo } }],
  })
    .sort({ last_message_at: -1 })
    .limit(PER_PASS)
    .lean<SocialConversationDoc[]>();
  const refreshed = await inSequence(waiting, refreshInPass);
  return refreshed.filter(Boolean).length;
}

/** "Refresh photo and name": unlike the scheduled pass, a refusal is told to the person who asked. */
export async function refreshProfile(id: string): Promise<void> {
  const conversation = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!conversation) throw new GraphQLError('Conversation not found', { extensions: { code: 'NOT_FOUND' } });
  try {
    await refresh(conversation);
  } catch (error) {
    if (error instanceof GraphQLError) throw error;
    const { account } = await messagingAccount(conversation.account_id);
    throw new GraphQLError(`The network did not give this person’s profile: ${await sendFailure(account, error)}`, { extensions: { code: 'LOOKUP_FAILED' } });
  }
}
