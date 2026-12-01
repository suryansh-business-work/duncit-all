import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { HTTP_URLS_IN_TEXT, TRAILING_PUNCTUATION } from '@utils/regex';
import { ShortLinkModel, type ShortLinkSource } from '../shortLink.model';
import { shortLinkService } from '../shortLink.service';
import { shortLinkClickService } from '../shortLinkClick.service';
import { SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import type { SocialPlatform } from './social.types';

/**
 * Every link in a message that goes out becomes a tracked duncit.com link, so
 * the chat can say who opened it. One short link per address per conversation:
 * sending the same page twice keeps counting on one link. An address Short
 * Links refuses (blocked, or plain http to someone else's site) goes out as it
 * was typed: a link is never a reason a message is not sent.
 */
export interface TrackedLink {
  url: string;
  short_url: string;
  short_link_id: string;
}

const SOURCE: Readonly<Partial<Record<SocialPlatform, ShortLinkSource>>> = { INSTAGRAM: 'INSTAGRAM', FACEBOOK: 'FACEBOOK', X: 'X_TWITTER' };
const MAX_LABEL = 120;

/** The addresses written in a text, each once, without the full stop or bracket that follows them. */
export function urlsIn(text: string): string[] {
  const found = [...text.matchAll(HTTP_URLS_IN_TEXT)].map(([url]) => url.replace(TRAILING_PUNCTUATION, ''));
  return [...new Set(found)].filter((url) => URL.canParse(url));
}

/** Whether an address already is one of our short links, so it is not shortened again. */
async function isShortLink(url: string, websiteUrl: string): Promise<boolean> {
  const parsed = new URL(url);
  if (parsed.origin !== new URL(websiteUrl).origin) return false;
  return Boolean(await ShortLinkModel.exists({ code: parsed.pathname.slice(1) }));
}

async function linkFor(url: string, conversation: SocialConversationDoc, userId: string | null): Promise<TrackedLink | null> {
  const earlier = await SocialMessageModel.findOne({ conversation_id: String(conversation._id), 'links.url': url }).select('links').lean();
  const known = earlier?.links.find((link) => link.url === url);
  if (known) return { url, short_url: known.short_url, short_link_id: known.short_link_id };
  const who = conversation.participant.username || conversation.participant.name || conversation.participant.external_id;
  try {
    const made = await shortLinkService.create(
      {
        label: `${conversation.platform} DM · ${who}`.slice(0, MAX_LABEL),
        destination_url: url,
        source: SOURCE[conversation.platform] ?? 'DIRECT_LINK_SHARE',
        medium: 'MESSAGING',
      },
      userId
    );
    return { url, short_url: made.short_url, short_link_id: made.id };
  } catch (error) {
    logs.server.warn('social-inbox', 'trackLink', { error, conversation_id: String(conversation._id), msg: 'the link could not be tracked and was sent as typed' });
    return null;
  }
}

/** The text with its links tracked, and the links that were. */
export async function trackLinks(text: string, conversation: SocialConversationDoc, userId: string | null): Promise<{ text: string; links: TrackedLink[] }> {
  const urls = urlsIn(text);
  if (urls.length === 0) return { text, links: [] };
  const { websiteUrl } = await getUrlConfigs();
  const made = await inSequence(urls, async (url) => ((await isShortLink(url, websiteUrl)) ? null : linkFor(url, conversation, userId)));
  const links = made.filter((link): link is TrackedLink => link !== null);
  // Longest first: an address that starts with another must not be cut by it.
  links.sort((a, b) => b.url.length - a.url.length);
  return { text: links.reduce((out, link) => out.replaceAll(link.url, link.short_url), text), links };
}

export type LinkClicks = Map<string, { clicks: number; last_clicked_at?: Date | null }>;

/** How often each link in these messages was opened. */
export async function linkClicks(messages: readonly Pick<SocialMessageDoc, 'links'>[]): Promise<LinkClicks> {
  const ids = [...new Set(messages.flatMap((message) => (message.links ?? []).map((link) => link.short_link_id)))];
  if (ids.length === 0) return new Map();
  const rows = await ShortLinkModel.find({ _id: { $in: ids } }).select('click_count last_clicked_at').lean();
  return new Map(rows.map((row) => [String(row._id), { clicks: row.click_count, last_clicked_at: row.last_clicked_at }]));
}

/** "Link insights" on a message: each tracked link in it with how often it was opened, from where and on what. */
export async function messageLinkInsights(messageId: string) {
  const message = isValidObjectId(messageId) ? await SocialMessageModel.findById(messageId).lean<SocialMessageDoc>() : null;
  if (!message) throw new GraphQLError('Message not found', { extensions: { code: 'NOT_FOUND' } });
  const clicks = await linkClicks([message]);
  return Promise.all(
    (message.links ?? []).map(async (link) => {
      const opened = clicks.get(link.short_link_id);
      return {
        link: {
          id: link.short_link_id,
          url: link.url,
          short_url: link.short_url,
          clicks: opened?.clicks ?? 0,
          last_clicked_at: opened?.last_clicked_at?.toISOString() ?? null,
        },
        stats: await shortLinkClickService.stats(link.short_link_id, 0),
      };
    })
  );
}
