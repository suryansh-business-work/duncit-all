import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { MAX_FRAMES, videoFrames, withDownloadedVideo, type VideoFrame } from '@modules/crm/marketing/social/social.media.frames';
import { encodeImage } from '@modules/crm/marketing/social/social.media.image';
import { inSequence } from '@utils/in-sequence';
import { ImageBudget } from '../../execute/media';
import { ToolInputError } from '../../execute/validate';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import {
  asToolError,
  failureOf,
  imageFacts,
  isExpiredLink,
  MARKETING_MEDIA_LISTING,
  pictureOf,
  postFailure,
  postIdSchema,
  postLabel,
  postSummary,
  picturesResult,
  readPostsMedia,
  refreshedItem,
  RESULT_FULL,
  SOCIAL_MEDIA_RULE,
  sizeOf,
  type LabelledPicture,
  type MediaItem,
  type PostMedia,
} from './social-media.shared';

/**
 * marketing_get_social_video_frames — stills spread evenly across a reel or
 * video, extracted on the server with FFmpeg and returned as native MCP image
 * content with their timestamps, optionally after the video's cover. Read-only.
 */

/** `75.5` → `01:15.500`. */
export function clock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = (seconds - minutes * 60).toFixed(3).padStart(6, '0');
  return `${String(minutes).padStart(2, '0')}:${rest}`;
}

function videoOf(post: PostMedia, mediaIndex: number | undefined): MediaItem {
  if (mediaIndex === undefined) {
    const first = post.items.find((item) => item.type === 'VIDEO');
    if (!first) throw new GraphQLError('This post has no video. Use marketing_get_social_post_media for its pictures.', { extensions: { code: 'NO_VIDEO' } });
    return first;
  }
  const item = post.items.find((each) => each.index === mediaIndex);
  if (!item) throw new ToolInputError('INVALID_ARGUMENTS', `media_index: this post has ${post.items.length} piece(s), numbered 0 to ${post.items.length - 1}.`);
  if (item.type !== 'VIDEO') throw new ToolInputError('INVALID_ARGUMENTS', `media_index: piece ${mediaIndex} is a picture, not a video.`);
  return item;
}

function readableVideo(video: MediaItem): string {
  if (!video.video_url) {
    throw new GraphQLError("Meta does not hand out this video's file (it withholds reels with licensed music). Its cover is available with marketing_get_social_post_media.", {
      extensions: { code: 'VIDEO_UNAVAILABLE' },
    });
  }
  return video.video_url;
}

type Extracted = { duration: number; frames: VideoFrame[] };

/** The frames, from a fresh link once if Meta's CDN says the first has expired. */
async function extract(context: ToolContext, post: PostMedia, video: MediaItem, count: number): Promise<{ extracted: Extracted; refreshed: boolean }> {
  const run = (url: string) => withDownloadedVideo(url, (file) => videoFrames(file, count, video.duration_seconds));
  try {
    return { extracted: await run(readableVideo(video)), refreshed: false };
  } catch (error) {
    if (!isExpiredLink(error)) throw asToolError(error);
    const fresh = await refreshedItem(context, post.post_id, video);
    if (!fresh?.video_url || fresh.video_url === video.video_url) throw asToolError(error);
    try {
      return { extracted: await run(fresh.video_url), refreshed: true };
    } catch (retryError) {
      throw asToolError(retryError);
    }
  }
}

interface Collected {
  budget: ImageBudget;
  pictures: LabelledPicture[];
  warnings: string[];
  refreshed: boolean;
}

/** The cover as the first picture; one that cannot be read is a warning, never the end of the call. */
async function addCover(context: ToolContext, post: PostMedia, video: MediaItem, out: Collected) {
  if (!video.image_url) return null;
  try {
    const { encoded, refreshed } = await pictureOf(context, post.post_id, video, 'standard');
    out.refreshed = refreshed;
    if (!out.budget.take(encoded.data.length, encoded.width, encoded.height)) return null;
    out.pictures.push({ label: `Image 1 — video cover · ${postLabel(post)} · media ${video.index + 1} · ${sizeOf(encoded)}`, encoded });
    return { image: 1, ...imageFacts(encoded) };
  } catch (error) {
    out.warnings.push(`The cover could not be read: ${failureOf(error).message}`);
    return null;
  }
}

async function encodedFrame(frame: VideoFrame) {
  try {
    return await encodeImage(frame.png, 'standard');
  } catch (error) {
    throw asToolError(error);
  }
}

/** Each still, encoded and labelled with where it sits in the video. */
async function addFrames(extracted: Extracted, count: number, post: PostMedia, video: MediaItem, out: Collected) {
  const frames: Array<ReturnType<typeof imageFacts> & { image: number; frame: number; timestamp_seconds: number; timestamp: string }> = [];
  await inSequence(extracted.frames, async (frame) => {
    const encoded = await encodedFrame(frame);
    if (!out.budget.take(encoded.data.length, encoded.width, encoded.height)) {
      out.warnings.push(`Frame ${frame.index + 1}: ${RESULT_FULL.message}`);
      return;
    }
    const image = out.pictures.length + 1;
    const at = `${clock(frame.seconds)} of ${clock(extracted.duration)}`;
    out.pictures.push({ label: `Image ${image} — frame ${frame.index + 1} of ${count} at ${at} · ${postLabel(post)} · media ${video.index + 1}`, encoded });
    frames.push({ image, frame: frame.index + 1, timestamp_seconds: frame.seconds, timestamp: clock(frame.seconds), ...imageFacts(encoded) });
  });
  return frames;
}

export const getSocialVideoFramesTool = defineTool({
  name: 'marketing_get_social_video_frames',
  title: "See stills from a social post's video",
  description: [
    "[Marketing · Read-only] Returns stills spread evenly across a Duncit Facebook or Instagram reel or video as images you can look at, each labelled with its timestamp, after the video's cover (include_thumbnail), followed by the post's details as JSON.",
    'frame_count is 1 to 10 (default 5); the stills sit in the middle of equal slices of the video, so the first is never a black opening frame. media_index picks a video inside a carousel; leave it out for the first video.',
    'The video is read fresh from Meta and processed on Duncit\'s server; it takes a few seconds.',
    SOCIAL_MEDIA_RULE,
  ].join(' '),
  category: 'marketing',
  listedOn: MARKETING_MEDIA_LISTING,
  outward: true,
  schema: z
    .object({
      post_id: postIdSchema,
      frame_count: z.number().int().min(1).max(MAX_FRAMES).default(5).describe('How many stills (1 to 10). Default 5.'),
      include_thumbnail: z.boolean().default(true).describe("Put the video's cover first. Default true."),
      media_index: z.number().int().min(0).max(19).optional().describe('Which video in a carousel (0 = first piece). Leave out for the first video.'),
    })
    .strict(),
  async run(context, args) {
    const [post] = await readPostsMedia(context, [args.post_id]);
    if (!post || post.error_code) throw postFailure(post);
    const video = videoOf(post, args.media_index);
    // Refuse a withheld video before spending a download on its cover.
    readableVideo(video);
    const out: Collected = { budget: new ImageBudget(), pictures: [], warnings: [], refreshed: false };
    const thumbnail = args.include_thumbnail ? await addCover(context, post, video, out) : null;
    const { extracted, refreshed } = await extract(context, post, video, args.frame_count);
    const frames = await addFrames(extracted, args.frame_count, post, video, out);
    return picturesResult(
      {
        post: postSummary(post),
        media_index: video.index,
        duration_seconds: Math.round(extracted.duration * 1000) / 1000,
        frame_count: frames.length,
        frames,
        thumbnail,
        source: post.source,
        url_refreshed: out.refreshed || refreshed,
        ...(out.warnings.length ? { warnings: out.warnings } : {}),
      },
      out.pictures,
      out.budget.tokens
    );
  },
});
