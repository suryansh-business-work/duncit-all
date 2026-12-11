import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import type { TableQueryInput } from '@utils/table-query';
import { ShortLinkClickModel } from '../shortLinkClick.model';
import { shortLinkClickService } from '../shortLinkClick.service';
import { SocialMessageModel, type SocialMessageDoc } from './social.conversation.model';

/**
 * Who opened a tracked link of a chat, click by click. A visitor is the Duncit
 * member the click was tied to, else the salted address hash; a click whose
 * visitor did not allow tracking carries neither, so nobody is guessed for it.
 */
interface Visitor {
  /** Visitors in the order they first opened the link, from 1. */
  visitor_no: number;
  visitor_clicks: number;
  user_id: string | null;
}

/** Every identified click on a link, by the visitor who made it. A chat link is sent to one person, so it has few. */
async function visitorsByClick(linkId: string): Promise<Map<string, Visitor>> {
  const clicks = await ShortLinkClickModel.find({ short_link_id: linkId }).select('user_id ip_hash').sort({ clicked_at: 1, _id: 1 }).lean();
  const visitors = new Map<string, Visitor>();
  const byClick = new Map<string, Visitor>();
  for (const click of clicks) {
    const userId = click.user_id ? String(click.user_id) : null;
    const key = userId ?? click.ip_hash;
    if (!key) continue;
    const visitor = visitors.get(key) ?? { visitor_no: visitors.size + 1, visitor_clicks: 0, user_id: userId };
    visitor.visitor_clicks += 1;
    visitors.set(key, visitor);
    byClick.set(String(click._id), visitor);
  }
  return byClick;
}

/** Names only: the chats’ roles are not shown a member’s email or phone here. */
export async function memberNames(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: ids } }).select('profile.first_name profile.last_name').lean();
  return new Map(users.map((user) => [String(user._id), [user.profile?.first_name, user.profile?.last_name].filter(Boolean).join(' ')]));
}

/** A page of the clicks on one link of a message, each with who made it and how often they opened the link. */
export async function messageLinkClicks(messageId: string, linkId: string, query?: TableQueryInput | null) {
  const message = isValidObjectId(messageId) ? await SocialMessageModel.findById(messageId).select('links').lean<Pick<SocialMessageDoc, 'links'>>() : null;
  // Only a link this message carries: the chats’ roles do not open every short link.
  if (!message?.links?.some((link) => link.short_link_id === linkId)) throw new GraphQLError('Link not found', { extensions: { code: 'NOT_FOUND' } });
  const [page, byClick] = await Promise.all([shortLinkClickService.table(linkId, query), visitorsByClick(linkId)]);
  const memberIds = new Set(page.rows.flatMap((row) => byClick.get(row.id)?.user_id ?? []));
  const names = await memberNames([...memberIds]);
  return {
    ...page,
    rows: page.rows.map((row) => {
      const visitor = byClick.get(row.id);
      return {
        ...row,
        visitor_name: names.get(visitor?.user_id ?? '') || null,
        visitor_no: visitor?.visitor_no ?? null,
        visitor_clicks: visitor?.visitor_clicks ?? null,
      };
    }),
  };
}
