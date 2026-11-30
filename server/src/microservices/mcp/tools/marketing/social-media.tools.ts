import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { inSequence } from '@utils/in-sequence';
import { ImageBudget } from '../../execute/media';
import { ToolInputError } from '../../execute/validate';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import {
  failureOf,
  imageFacts,
  MARKETING_MEDIA_LISTING,
  pictureOf,
  pieceLabel,
  postFailure,
  postIdSchema,
  postLabel,
  postSummary,
  picturesResult,
  readPostsMedia,
  resolutionSchema,
  RESULT_FULL,
  SOCIAL_MEDIA_RULE,
  sizeOf,
  type LabelledPicture,
  type MediaItem,
  type PostMedia,
} from './social-media.shared';

/**
 * marketing_get_social_post_media and marketing_get_social_posts_media_batch —
 * the actual pictures of Duncit's Facebook and Instagram posts, returned as
 * native MCP image content an AI client's vision model can look at. Read-only:
 * nothing is stored, nothing is posted.
 */

/** Every piece of one post, when no media_index is given. */
const MAX_PIECES_PER_CALL = 10;
const MAX_BATCH_POSTS = 20;
const MAX_BATCH_IMAGES = 20;

type MediaResolution = z.infer<typeof resolutionSchema>;

/** One returned picture, as the JSON describes it; `image` is its place among the pictures (1 = first). */
interface ImageRow extends ReturnType<typeof imageFacts> {
  image: number;
  media_index: number;
  media_type: 'IMAGE' | 'VIDEO_COVER';
}

interface Gathered {
  pictures: LabelledPicture[];
  rows: Array<{ post_id: string; row: ImageRow }>;
  skipped: Array<{ post_id: string; media_index: number; code: string; message: string }>;
  refreshed: Set<string>;
  budget: ImageBudget;
}

/** Download and encode each planned piece in turn; a piece that fails is listed, not fatal. */
async function gather(context: ToolContext, plan: ReadonlyArray<{ post: PostMedia; item: MediaItem }>, resolution: MediaResolution): Promise<Gathered> {
  const done: Gathered = { pictures: [], rows: [], skipped: [], refreshed: new Set(), budget: new ImageBudget() };
  await inSequence(plan, async ({ post, item }) => {
    try {
      const { encoded, refreshed } = await pictureOf(context, post.post_id, item, resolution);
      if (refreshed) done.refreshed.add(post.post_id);
      if (!done.budget.take(encoded.data.length, encoded.width, encoded.height)) {
        done.skipped.push({ post_id: post.post_id, media_index: item.index, ...RESULT_FULL });
        return;
      }
      const image = done.pictures.length + 1;
      done.pictures.push({ label: `Image ${image} — ${postLabel(post)} · ${pieceLabel(post, item)} · ${sizeOf(encoded)}`, encoded });
      const media_type = item.type === 'VIDEO' ? 'VIDEO_COVER' : 'IMAGE';
      done.rows.push({ post_id: post.post_id, row: { image, media_index: item.index, media_type, ...imageFacts(encoded) } });
    } catch (error) {
      done.skipped.push({ post_id: post.post_id, media_index: item.index, ...failureOf(error) });
    }
  });
  return done;
}

const rowsOf = (done: Gathered, postId: string): ImageRow[] => done.rows.filter((entry) => entry.post_id === postId).map((entry) => entry.row);

/** Nothing came back: the first piece's own failure, with its code, is the answer. */
function nothingGathered(done: Gathered): GraphQLError {
  const first = done.skipped[0];
  return new GraphQLError(first?.message ?? 'No picture could be read.', { extensions: { code: first?.code ?? 'NO_MEDIA' } });
}

export const getSocialPostMediaTool = defineTool({
  name: 'marketing_get_social_post_media',
  title: "See a social post's pictures",
  description: [
    "[Marketing · Read-only] Returns the actual pictures of one Duncit Facebook or Instagram post as images you can look at — a single image, every slide of a carousel, or a reel's or video's cover — followed by the post's details (date, caption, likes) as JSON.",
    'The links are read fresh from Meta each time, so posts whose saved media_url has expired still work. Find the post id with marketing_social_posts_table.',
    'media_index picks one piece (0 = first); leave it out for every piece (up to 10). For stills from inside a video, use marketing_get_social_video_frames.',
    SOCIAL_MEDIA_RULE,
  ].join(' '),
  category: 'marketing',
  listedOn: MARKETING_MEDIA_LISTING,
  outward: true,
  schema: z
    .object({
      post_id: postIdSchema,
      media_index: z.number().int().min(0).max(19).optional().describe('Which piece: 0 for the first. Leave out for every piece (up to 10).'),
      resolution: resolutionSchema,
    })
    .strict(),
  async run(context, args) {
    const [post] = await readPostsMedia(context, [args.post_id]);
    if (!post || post.error_code) throw postFailure(post);
    let items = post.items.slice(0, MAX_PIECES_PER_CALL);
    if (args.media_index !== undefined) {
      const item = post.items.find((each) => each.index === args.media_index);
      if (!item) throw new ToolInputError('INVALID_ARGUMENTS', `media_index: this post has ${post.items.length} piece(s), numbered 0 to ${post.items.length - 1}.`);
      items = [item];
    }
    const done = await gather(context, items.map((item) => ({ post, item })), args.resolution);
    if (done.pictures.length === 0) throw nothingGathered(done);
    return picturesResult(
      {
        post: postSummary(post),
        resolution: args.resolution,
        source: post.source,
        stored_url_expired: post.stored_url_expired,
        url_refreshed: done.refreshed.size > 0,
        images: rowsOf(done, post.post_id),
        skipped: done.skipped,
        ...(post.warning ? { warning: post.warning } : {}),
      },
      done.pictures,
      done.budget.tokens
    );
  },
});

/** Every post's first piece, then every post's second, and so on — so each post is seen before any gets a second picture. */
export function roundRobin(posts: readonly PostMedia[], max: number): Array<{ post: PostMedia; item: MediaItem }> {
  const plan: Array<{ post: PostMedia; item: MediaItem }> = [];
  const deepest = Math.max(0, ...posts.map((post) => post.items.length));
  for (let round = 0; round < deepest && plan.length < max; round += 1) {
    for (const post of posts) {
      const item = post.items[round];
      if (item && plan.length < max) plan.push({ post, item });
    }
  }
  return plan;
}

export const getSocialPostsMediaBatchTool = defineTool({
  name: 'marketing_get_social_posts_media_batch',
  title: 'See several social posts’ pictures',
  description: [
    '[Marketing · Read-only] Returns the actual pictures of up to 20 Duncit Facebook or Instagram posts as images you can look at, each labelled with its post id, network and date, followed by every post\'s details (caption, date, likes) as JSON.',
    'Every post\'s first picture comes before any post\'s second, up to max_images (default 10). A post that cannot be read is listed under failed with its reason; the rest still come back.',
    SOCIAL_MEDIA_RULE,
  ].join(' '),
  category: 'marketing',
  listedOn: MARKETING_MEDIA_LISTING,
  outward: true,
  schema: z
    .object({
      post_ids: z.array(postIdSchema).min(1).max(MAX_BATCH_POSTS).describe('Post ids from marketing_social_posts_table (1 to 20).'),
      max_images: z.number().int().min(1).max(MAX_BATCH_IMAGES).default(10).describe('The most pictures to return across all posts (1 to 20). Default 10.'),
      resolution: resolutionSchema,
    })
    .strict(),
  async run(context, args) {
    const posts = await readPostsMedia(context, args.post_ids);
    const readable = posts.filter((post) => !post.error_code);
    const failed: Array<{ post_id: string; code: string; message: string }> = posts
      .filter((post) => post.error_code)
      .map((post) => ({ post_id: post.post_id, code: post.error_code ?? 'NOT_FOUND', message: post.error ?? 'The post media could not be read.' }));
    const done = await gather(context, roundRobin(readable, args.max_images), args.resolution);
    if (done.pictures.length === 0) {
      const reasons = [...failed, ...done.skipped].map((row) => `${row.post_id}: ${row.message}`).join('; ');
      throw new GraphQLError(`No picture could be read. ${reasons}`, { extensions: { code: 'NO_MEDIA_RETRIEVED' } });
    }
    return picturesResult(
      {
        requested: posts.length,
        resolution: args.resolution,
        images_returned: done.pictures.length,
        max_images: args.max_images,
        posts: readable.map((post) => ({
          ...postSummary(post),
          source: post.source,
          stored_url_expired: post.stored_url_expired,
          url_refreshed: done.refreshed.has(post.post_id),
          images: rowsOf(done, post.post_id),
          ...(post.warning ? { warning: post.warning } : {}),
        })),
        failed,
        skipped: done.skipped,
      },
      done.pictures,
      done.budget.tokens
    );
  },
});
