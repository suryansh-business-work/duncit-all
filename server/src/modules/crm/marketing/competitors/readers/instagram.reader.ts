import { lookupProfile } from '../../socialIntel/socialIntel.service';
import { noRead, readOf, type SourceReader } from '../competitor.types';
import { dateOf, postItem, postMetrics } from './reader.posts';

/**
 * An Instagram business or creator account, through Instagram's own Business
 * Discovery: the one official way to read somebody else's account. It shares the
 * lookup's cache, hourly budget and breaker with CRM and Social Intelligence, so
 * tracking competitors can never spend the reads lead checks need.
 */
export const readInstagram: SourceReader = async (source, options) => {
  const lookup = await lookupProfile(source.handle, { media_limit: options.posts, now: options.now });
  const why = lookup.diagnostics[0]?.message ?? '';
  if (!lookup.profile) return noRead(lookup.status === 'NOT_READABLE' ? 'UNREADABLE' : 'FAILED', 'OFFICIAL_API', why);
  const { profile } = lookup;
  const items = lookup.media.map((media) =>
    postItem({
      external_id: media.id,
      kind: media.media_type === 'VIDEO' ? 'VIDEO' : 'POST',
      text: media.caption,
      url: media.permalink,
      media_type: media.media_product_type === 'REELS' ? 'REELS' : media.media_type,
      published_at: dateOf(media.timestamp),
      likes: media.like_count,
      comments: media.comments_count,
    })
  );
  return readOf('OFFICIAL_API', {
    // A stale read is the last one kept: shown, with why it is old.
    message: lookup.stale || lookup.diagnostics.length > 0 ? why : '',
    profile: { name: profile.name || profile.username, bio: profile.biography, picture_url: profile.profile_picture_url, website: profile.website },
    metrics: postMetrics(items, { followers: profile.followers, posts_total: profile.media_count, now: options.now }),
    items,
    links: profile.website ? [profile.website] : [],
  });
};
