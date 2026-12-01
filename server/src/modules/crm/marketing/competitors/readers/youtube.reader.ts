import { bearer, count, socialJson, withQuery } from '../../social/providers/http';
import { YOUTUBE_SERVICE, youtubeReader } from '../../social/providers/youtube';
import { socialCredentials } from '../../social/social.credentials';
import { SocialAccountModel } from '../../social/social.model';
import { freshHandle, type AccountWithTokens } from '../../social/social.sync';
import { noRead, readOf, type ReadOptions, type SourceRead, type SourceReader } from '../competitor.types';
import { readByWebSearch } from './listing.reader';
import { dateOf, postItem, postMetrics } from './reader.posts';

/**
 * A YouTube channel. With one of Duncit's own channels connected, the Data API
 * reads any public channel through it (subscribers, views, likes, comments).
 * Without one, only what Google shows of the channel is kept, and the read says
 * what to connect.
 */
const API = 'https://www.googleapis.com/youtube/v3';
const PAGE_SIZE = 50;
/** YouTube calls a vertical video of up to three minutes a Short. */
const SHORT_SECONDS = 180;
const CONNECT_FIRST = 'Connect a YouTube channel in Social Accounts to read subscribers, views, likes and comments. Until then only what Google shows is kept.';

interface Channel {
  snippet?: { title?: string; description?: string; thumbnails?: { default?: { url?: string } } };
  statistics?: { subscriberCount?: string; videoCount?: string; hiddenSubscriberCount?: boolean };
  contentDetails?: { relatedPlaylists?: { uploads?: string } };
}

interface Video {
  id: string;
  snippet?: { title?: string; description?: string; publishedAt?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  contentDetails?: { duration?: string };
}

/** The token of a connected channel, good for the next few minutes; '' when none is connected. */
async function channelToken(): Promise<string> {
  const account = await SocialAccountModel.findOne({ platform: 'YOUTUBE', status: 'CONNECTED' })
    .sort({ _id: 1 })
    .select('+access_token +refresh_token')
    .lean<AccountWithTokens>();
  const creds = account ? await socialCredentials(account.provider, account.env_entry_id) : null;
  if (!account || !creds) return '';
  return (await freshHandle(account, youtubeReader, creds)).access_token;
}

const ask = <T>(path: string, token: string, params: Record<string, string>) =>
  socialJson<T>(YOUTUBE_SERVICE, withQuery(`${API}${path}`, params), { headers: bearer(token) });

/** PT1H2M3S as seconds; 0 when it is not a duration. */
export function durationSeconds(raw: string): number {
  const match = /^P(?:(\d{1,3})D)?T(?:(\d{1,3})H)?(?:(\d{1,3})M)?(?:(\d{1,3})S)?$/.exec(raw);
  if (!match) return 0;
  const [days = 0, hours = 0, minutes = 0, seconds = 0] = match.slice(1).map((part) => Number(part ?? 0));
  return days * 86_400 + hours * 3600 + minutes * 60 + seconds;
}

const optional = (value: string | undefined): number | null => (value === undefined ? null : count(value));

function videoItem(video: Video) {
  const seconds = durationSeconds(video.contentDetails?.duration ?? '');
  return postItem({
    external_id: video.id,
    kind: 'VIDEO',
    title: video.snippet?.title ?? '',
    text: video.snippet?.description ?? '',
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
    media_type: seconds > 0 && seconds <= SHORT_SECONDS ? 'SHORT' : 'VIDEO',
    published_at: dateOf(video.snippet?.publishedAt),
    likes: optional(video.statistics?.likeCount),
    comments: optional(video.statistics?.commentCount),
    views: optional(video.statistics?.viewCount),
  });
}

/** The channel's newest videos, with their numbers. */
async function videosOf(uploads: string, token: string, limit: number): Promise<Video[]> {
  if (!uploads) return [];
  const list = await ask<{ items?: { contentDetails?: { videoId?: string } }[] }>('/playlistItems', token, {
    part: 'contentDetails',
    playlistId: uploads,
    maxResults: String(Math.min(PAGE_SIZE, limit)),
  });
  const ids = (list.items ?? []).map((item) => item.contentDetails?.videoId ?? '').filter(Boolean);
  if (ids.length === 0) return [];
  return (await ask<{ items?: Video[] }>('/videos', token, { part: 'snippet,statistics,contentDetails', id: ids.join(',') })).items ?? [];
}

async function readByApi(handle: string, token: string, options: ReadOptions): Promise<SourceRead> {
  const who: Record<string, string> = handle.startsWith('@') ? { forHandle: handle } : { id: handle };
  const found = await ask<{ items?: Channel[] }>('/channels', token, { part: 'snippet,statistics,contentDetails', ...who });
  const channel = found.items?.[0];
  if (!channel) return noRead('UNREADABLE', 'OFFICIAL_API', 'YouTube has no public channel under this name.');
  const items = (await videosOf(channel.contentDetails?.relatedPlaylists?.uploads ?? '', token, options.posts)).map(videoItem);
  const hidden = channel.statistics?.hiddenSubscriberCount === true;
  const followers = hidden ? null : optional(channel.statistics?.subscriberCount);
  return readOf('OFFICIAL_API', {
    message: hidden ? 'This channel hides its subscriber count.' : '',
    profile: { name: channel.snippet?.title ?? '', bio: channel.snippet?.description ?? '', picture_url: channel.snippet?.thumbnails?.default?.url ?? '' },
    metrics: postMetrics(items, { followers, posts_total: optional(channel.statistics?.videoCount), now: options.now }),
    items,
  });
}

export const readYoutube: SourceReader = async (source, options) => {
  const token = await channelToken();
  if (token) return readByApi(source.handle, token, options);
  const read = await readByWebSearch(source, options);
  return read.items.length > 0 ? { ...read, message: CONNECT_FIRST } : read;
};
