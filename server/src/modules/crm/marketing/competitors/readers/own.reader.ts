import { isValidObjectId } from 'mongoose';
import { SocialAccountModel, SocialPostModel } from '../../social/social.model';
import { WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { toDate } from '@modules/crm/whatsapp/whatsapp.ingest';
import { EMAILS_IN_TEXT } from '@utils/regex';
import { noRead, readOf, type SourceReader } from '../competitor.types';
import { groupReader } from '../competitor.whatsapp';
import { perWeek } from './listing.reader';
import { postItem, postMetrics } from './reader.posts';

/** What Duncit can read from inside: its own connected accounts, and the WhatsApp groups its linked numbers are members of. */

/** One of Duncit's own accounts, from what its sync already stored; nothing is asked of the network. An account's 0 followers is the count it starts with, so it is unknown. */
export const readConnectedAccount: SourceReader = async (source, options) => {
  const account = isValidObjectId(source.social_account_id) ? await SocialAccountModel.findById(source.social_account_id).lean() : null;
  if (!account) return noRead('FAILED', 'CONNECTED_ACCOUNT', 'This account is no longer connected in Social Accounts.');
  const posts = await SocialPostModel.find({ account_id: String(account._id) }).sort({ published_at: -1 }).limit(options.posts).lean();
  const items = posts.map((post) =>
    postItem({
      external_id: post.external_id,
      kind: post.platform === 'YOUTUBE' ? 'VIDEO' : 'POST',
      text: post.text,
      url: post.permalink,
      media_type: post.platform === 'YOUTUBE' ? 'VIDEO' : '',
      published_at: post.published_at,
      likes: post.likes,
      comments: post.comments,
      views: post.views ?? null,
    })
  );
  return readOf('CONNECTED_ACCOUNT', {
    message: account.status === 'CONNECTED' ? '' : 'The account needs reconnecting in Social Accounts, so these are its last figures.',
    profile: { name: account.name, picture_url: account.avatar_url, website: account.profile_url },
    metrics: postMetrics(items, { followers: account.followers || null, posts_total: null, now: options.now }),
    items,
  });
};

const MASK = '[removed]';
/** A number in any script's digits, however it is spaced or dashed; a date goes too, which costs nothing here. */
const NUMBERS = /\+?\p{Nd}[\p{Nd}\p{Zs}\p{Pd}.()]{6,18}\p{Nd}/gu;

/** A group message with every number, email and tag of a person taken out: what is said matters, who said it does not. */
export function withoutPeople(text: string): string {
  return text.replaceAll(EMAILS_IN_TEXT, MASK).replaceAll(NUMBERS, MASK).replaceAll(/@\p{Nd}{5,15}/gu, MASK);
}

/**
 * A WhatsApp group one of the linked numbers is already in. Messages are kept
 * without their sender and with every contact removed; Duncit never joins a
 * group by itself, and nothing is sent to it.
 */
export const readWhatsappGroup: SourceReader = async (source, options) => {
  const group = await WaGroupModel.findOne({ connection_key: 'default', group_jid: source.handle }).lean();
  if (!group) {
    return noRead('UNREADABLE', 'WHATSAPP', 'None of the linked WhatsApp numbers is in this group. Join it from the phone, extract the groups in CRM › WhatsApp, then pick it here.');
  }
  const reader = await groupReader(source.handle);
  if (!reader) return noRead('FAILED', 'WHATSAPP', 'The WhatsApp number that is in this group is not connected. Link it in CRM › WhatsApp.');
  const rows = await reader.client.history(reader.session, source.handle, options.messages);
  const items = rows
    .filter((row) => row.id && (row.body ?? '').trim())
    .map((row) =>
      postItem({
        external_id: String(row.id),
        kind: 'MESSAGE',
        text: withoutPeople(String(row.body)),
        media_type: row.type ?? '',
        published_at: toDate(row.timestamp),
      })
    );
  return readOf('WHATSAPP', {
    profile: { name: group.name, bio: withoutPeople(group.description ?? '') },
    metrics: {
      members: group.members_count || null,
      messages_per_week: perWeek(items.map((item) => item.published_at), options.now),
    },
    items,
  });
};
