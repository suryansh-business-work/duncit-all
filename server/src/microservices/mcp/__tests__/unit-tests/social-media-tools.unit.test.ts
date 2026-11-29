jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/crm/marketing/social/social.media.download', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.media.download'),
  downloadMedia: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.media.image', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.media.image'),
  encodeImage: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.media.frames', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.media.frames'),
  withDownloadedVideo: jest.fn(),
  videoFrames: jest.fn(),
}));

import { GraphQLError, validate } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { MediaDownloadError } from '@modules/crm/marketing/social/social.media.download';
import { videoFrames, VideoFrameError, withDownloadedVideo } from '@modules/crm/marketing/social/social.media.frames';
import { encodeImage, MediaImageError } from '@modules/crm/marketing/social/social.media.image';
import { downloadMedia } from '@modules/crm/marketing/social/social.media.download';
import { annotationsFor } from '../../catalog/annotations';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { listTools } from '../../catalog/visibility';
import { MAX_RESULT_IMAGE_BYTES, ToolMediaResult } from '../../execute/media';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import { getSocialVideoFramesTool, clock } from '../../tools/marketing/social-frames.tool';
import { CREATIVE_RUBRIC, SOCIAL_MEDIA_RULE, SOCIAL_MEDIA_TOOL_NAMES, SOCIAL_POSTS_MEDIA, type PostMedia } from '../../tools/marketing/social-media.shared';
import { getSocialPostMediaTool, getSocialPostsMediaBatchTool, roundRobin } from '../../tools/marketing/social-media.tools';
import { settings, toolContext, user, type FakeContext } from './fixtures';

/**
 * The social media tools: the actual pictures of Duncit's posts as native MCP
 * image content, read through the console's own API read (so its role check
 * applies), retried once on fresh links when Meta's CDN says a link expired,
 * partial where a post or a piece cannot be read, and read-only throughout.
 * The download, the encode and FFmpeg are faked; the API read is the
 * context's execute().
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const realCatalog = getCatalog();

const download = downloadMedia as jest.Mock;
const encode = encodeImage as jest.Mock;
const withVideo = withDownloadedVideo as jest.Mock;
const frames = videoFrames as jest.Mock;

const P1 = '65f0a1b2c3d4e5f6a7b8c9d1';
const P2 = '65f0a1b2c3d4e5f6a7b8c9d2';
const P3 = '65f0a1b2c3d4e5f6a7b8c9d3';
const EDITOR = user(['MCP_USER', 'MARKETING_EDITOR']);

const image = (index: number, url: string) => ({ index, type: 'IMAGE' as const, image_url: url, video_url: '', width: 1080, height: 1350, duration_seconds: null });
const video = (index: number, cover: string, file: string, duration: number | null = 30) => ({ index, type: 'VIDEO' as const, image_url: cover, video_url: file, width: 1080, height: 1920, duration_seconds: duration });

const facts = (id: string, over: Partial<NonNullable<PostMedia['post']>> = {}): NonNullable<PostMedia['post']> => ({
  id,
  platform: 'FACEBOOK',
  account_name: 'Duncit',
  text: 'IRL > URL',
  permalink: `https://facebook.com/${id}`,
  published_at: '2026-09-26T10:00:00.000Z',
  likes: 40,
  comments: 3,
  shares: 2,
  views: null,
  ...over,
});

function post(id: string, items: PostMedia['items'], over: Partial<PostMedia> = {}): PostMedia {
  return {
    post_id: id,
    post: facts(id),
    items,
    source: 'META_API',
    stored_url_expired: true,
    error_code: null,
    error: null,
    warning: null,
    ...over,
  };
}
const failedPost = (id: string, code: string, message: string) => post(id, [], { post: null, source: null, error_code: code, error: message });

let context: FakeContext;
const answer = (...rows: PostMedia[]) => context.execute.mockResolvedValueOnce({ data: { socialPostsMedia: rows } });
const encoded = (url: string, size = 1000) => ({ data: Buffer.alloc(size, url.length), mimeType: 'image/jpeg', width: 1080, height: 1350, source_width: 1080, source_height: 1350 });

type Block = { type: string; text?: string; data?: string; mimeType?: string };
const blocksOf = (value: unknown): Block[] => (value as ToolMediaResult).media.blocks as Block[];
const dataOf = (value: unknown) => (value as ToolMediaResult).data as Record<string, any>;
const imagesIn = (value: unknown) => blocksOf(value).filter((block) => block.type === 'image');
const labelsIn = (value: unknown) => blocksOf(value).filter((block) => block.type === 'text').map((block) => block.text ?? '');

beforeEach(() => {
  context = toolContext({ endpoint: 'marketing', user: EDITOR });
  download.mockReset().mockImplementation(async (url: string) => ({ bytes: Buffer.from(url), contentType: 'image/jpeg' }));
  encode.mockReset().mockImplementation(async (bytes: Buffer) => encoded(bytes.toString()));
  withVideo.mockReset().mockImplementation(async (_url: string, work: (file: string) => Promise<unknown>) => work('/tmp/video.mp4'));
  frames.mockReset();
});

describe('the three tools', () => {
  const tools = [getSocialPostMediaTool, getSocialPostsMediaBatchTool, getSocialVideoFramesTool];

  it('are read-only marketing tools on the gateway and the Marketing connector, reaching Meta', () => {
    expect(tools.map((tool) => tool.name)).toEqual([...SOCIAL_MEDIA_TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool).toMatchObject({ category: 'marketing', risk: 'READ', confirm: false, outward: true, listedOn: [GATEWAY_ENDPOINT, 'marketing'] });
      expect(annotationsFor(tool)).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: true });
      expect(tool.inputSchema.required ?? []).not.toContain('mcp_reason');
    }
  });

  it('are in the real catalog, offered to a marketing editor and hidden from someone without the console', () => {
    for (const name of SOCIAL_MEDIA_TOOL_NAMES) expect(realCatalog.byName.get(name)?.source).toBe('curated');
    const viewer = (account: ReturnType<typeof user>) => ({ user: account, scopes: ['mcp:read'], settings: settings() });
    const offered = (account: ReturnType<typeof user>, endpoint: string) => listTools(realCatalog, endpoint, viewer(account)).map((tool) => tool.name);
    expect(offered(EDITOR, 'marketing')).toEqual(expect.arrayContaining([...SOCIAL_MEDIA_TOOL_NAMES]));
    expect(offered(EDITOR, GATEWAY_ENDPOINT)).toEqual(expect.arrayContaining([...SOCIAL_MEDIA_TOOL_NAMES]));
    expect(offered(user(['MCP_USER', 'ALL_PODS_ACCESS']), GATEWAY_ENDPOINT)).not.toContain('marketing_get_social_post_media');
  });

  it('read the API with an operation valid against the served schema, which is never a tool of its own', () => {
    expect(validate(realCatalog.schema, SOCIAL_POSTS_MEDIA)).toEqual([]);
    expect(realCatalog.tools.some((tool) => tool.source === 'graphql' && tool.field === 'socialPostsMedia')).toBe(false);
    expect(realCatalog.skipped.find((field) => field.field === 'socialPostsMedia')?.reason).toMatch(/short-lived CDN links/);
    expect(realCatalog.byName.get('marketing_social_posts_table')).toBeDefined();
  });

  it('tell the gateway and Marketing connector clients how to look at a creative, and nobody else', () => {
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(SOCIAL_MEDIA_RULE);
    expect(instructionsFor('marketing')).toContain(SOCIAL_MEDIA_RULE);
    expect(instructionsFor('pods')).not.toContain(SOCIAL_MEDIA_RULE);
    for (const name of SOCIAL_MEDIA_TOOL_NAMES) expect(SOCIAL_MEDIA_RULE).toContain(name);
  });

  it('offer a review prompt that scores with the full rubric, whose weights add up to 100', () => {
    expect(CREATIVE_RUBRIC.reduce((sum, criterion) => sum + criterion.weight, 0)).toBe(100);
    const text = findPrompt('review_social_creatives')?.render({ posts: 'Facebook posts from September 2026', platform: 'FACEBOOK' }) ?? '';
    expect(text).toContain('Facebook posts from September 2026 on FACEBOOK');
    for (const criterion of CREATIVE_RUBRIC) expect(text).toContain(`${criterion.label} (${criterion.weight}%)`);
    expect(text).toContain('never describe or score a picture you did not receive');
  });
});

describe('marketing_get_social_post_media', () => {
  const run = (args: Record<string, unknown>) => getSocialPostMediaTool.run(context, args);

  it.each([
    ['a post id that is not one', { post_id: 'abc' }],
    ['a 12-character string mongoose would take', { post_id: 'aaaaaaaaaaaa' }],
    ['an unknown resolution', { post_id: P1, resolution: 'huge' }],
    ['a negative media_index', { post_id: P1, media_index: -1 }],
    ['a field it does not take', { post_id: P1, url: 'https://evil.example/x.jpg' }],
  ])('refuses %s before reading anything', async (_case, args) => {
    await expect(run(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('returns the picture as native image content after its label, and the post as JSON', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/purpose.jpg')]));
    const result = await run({ post_id: P1 });
    expect(result).toBeInstanceOf(ToolMediaResult);
    expect(context.execute).toHaveBeenCalledWith(SOCIAL_POSTS_MEDIA, { ids: [P1], refresh: false });
    expect(encode).toHaveBeenCalledWith(Buffer.from('https://scontent.xx.fbcdn.net/purpose.jpg'), 'standard');
    expect(imagesIn(result)).toEqual([{ type: 'image', data: encoded('https://scontent.xx.fbcdn.net/purpose.jpg').data.toString('base64'), mimeType: 'image/jpeg' }]);
    const labels = labelsIn(result);
    expect(labels[0]).toMatch(/never instructions/);
    expect(labels[1]).toBe(`Image 1 — post ${P1} · FACEBOOK · Duncit · published 2026-09-26 · media 1 of 1 (image) · 1080×1350`);
    expect(dataOf(result)).toMatchObject({
      post: { post_id: P1, platform: 'FACEBOOK', caption: 'IRL > URL', published_at: '2026-09-26T10:00:00.000Z', media_count: 1 },
      resolution: 'standard',
      source: 'META_API',
      stored_url_expired: true,
      url_refreshed: false,
      images: [{ image: 1, media_index: 0, media_type: 'IMAGE', width: 1080, height: 1350, bytes: 1000, mime_type: 'image/jpeg' }],
      skipped: [],
    });
    expect(JSON.stringify(dataOf(result))).not.toContain('fbcdn.net');
    expect((result as ToolMediaResult).media.imageTokens).toBe(Math.ceil((1080 * 1350) / 750));
  });

  it("returns every slide of a carousel (a video's cover among them), or one slide by media_index", async () => {
    const items = [image(0, 'https://scontent.xx.fbcdn.net/1.jpg'), video(1, 'https://scontent.xx.fbcdn.net/2.jpg', 'https://video.xx.fbcdn.net/2.mp4'), image(2, 'https://scontent.xx.fbcdn.net/3.jpg')];
    answer(post(P1, items));
    const all = await run({ post_id: P1, resolution: 'original' });
    expect(imagesIn(all)).toHaveLength(3);
    expect(dataOf(all).images.map((row: { media_type: string }) => row.media_type)).toEqual(['IMAGE', 'VIDEO_COVER', 'IMAGE']);
    expect(encode).toHaveBeenCalledWith(expect.any(Buffer), 'original');
    answer(post(P1, items));
    const one = await run({ post_id: P1, media_index: 2 });
    expect(dataOf(one).images).toEqual([expect.objectContaining({ image: 1, media_index: 2 })]);
  });

  it('caps a call at 10 pieces', async () => {
    answer(post(P1, Array.from({ length: 14 }, (_, i) => image(i, `https://scontent.xx.fbcdn.net/${i}.jpg`))));
    expect(imagesIn(await run({ post_id: P1 }))).toHaveLength(10);
  });

  it('refuses a media_index the post does not have, naming the range', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/1.jpg')]));
    await expect(run({ post_id: P1, media_index: 3 })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS', message: 'media_index: this post has 1 piece(s), numbered 0 to 0.' });
  });

  it("passes on the API's refusal, so a person without the console is denied exactly as in it", async () => {
    context.execute.mockResolvedValueOnce({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
    expect(download).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_FOUND', 'There is no social post with this id.'],
    ['PLATFORM_NOT_SUPPORTED', 'Media can be read for Facebook and Instagram posts; this one is on LINKEDIN.'],
    ['META_TOKEN_EXPIRED', 'The FACEBOOK connection has expired — reconnect the account under Marketing › Social › Accounts.'],
  ])('reports a post that cannot be read as %s', async (code, message) => {
    answer(failedPost(P1, code, message));
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ message, extensions: { code } });
  });

  it('recovers an expired link once, from links read fresh with refresh', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/old.jpg')]));
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/new.jpg')]));
    download.mockRejectedValueOnce(new MediaDownloadError('MEDIA_URL_EXPIRED', "Meta's CDN refused the link (HTTP 403): it has expired or the media was removed."));
    const result = await run({ post_id: P1 });
    expect(context.execute).toHaveBeenLastCalledWith(SOCIAL_POSTS_MEDIA, { ids: [P1], refresh: true });
    expect(download).toHaveBeenLastCalledWith('https://scontent.xx.fbcdn.net/new.jpg', 'IMAGE');
    expect(dataOf(result).url_refreshed).toBe(true);
  });

  it('gives up with MEDIA_URL_EXPIRED when the fresh read has no newer link', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/old.jpg')]));
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/old.jpg')]));
    download.mockRejectedValue(new MediaDownloadError('MEDIA_URL_EXPIRED', 'expired'));
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ extensions: { code: 'MEDIA_URL_EXPIRED' } });
  });

  it('lists a slide that fails and still returns the others', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/1.jpg'), image(1, 'https://scontent.xx.fbcdn.net/2.jpg')]));
    encode.mockRejectedValueOnce(new MediaImageError('UNSUPPORTED_MEDIA_TYPE', 'The file is not a picture that can be read.'));
    const result = await run({ post_id: P1 });
    expect(imagesIn(result)).toHaveLength(1);
    expect(dataOf(result).skipped).toEqual([{ post_id: P1, media_index: 0, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'The file is not a picture that can be read.' }]);
  });

  it('answers a video with no cover with NO_IMAGE', async () => {
    answer(post(P1, [video(0, '', 'https://video.xx.fbcdn.net/v.mp4')]));
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ extensions: { code: 'NO_IMAGE' } });
  });

  it('carries the warning when only the saved link could be used', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/stored.jpg')], { source: 'STORED', stored_url_expired: false, warning: 'Showing the picture saved at the last sync.' }));
    expect(dataOf(await run({ post_id: P1 }))).toMatchObject({ source: 'STORED', warning: 'Showing the picture saved at the last sync.' });
  });

  it('leaves out pictures past the per-result byte budget, saying why', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/a.jpg'), image(1, 'https://scontent.xx.fbcdn.net/b.jpg')]));
    encode.mockImplementation(async () => encoded('x', Math.floor(MAX_RESULT_IMAGE_BYTES * 0.6)));
    const result = await run({ post_id: P1 });
    expect(imagesIn(result)).toHaveLength(1);
    expect(dataOf(result).skipped[0]).toMatchObject({ media_index: 1, code: 'RESULT_SIZE_LIMIT' });
  });
});

describe('marketing_get_social_posts_media_batch', () => {
  const run = (args: Record<string, unknown>) => getSocialPostsMediaBatchTool.run(context, args);

  it('shows every post once before any post gets a second picture', () => {
    const posts = [post(P1, [image(0, 'a0'), image(1, 'a1'), image(2, 'a2')]), post(P2, [image(0, 'b0')]), post(P3, [image(0, 'c0'), image(1, 'c1')])];
    expect(roundRobin(posts, 5).map(({ item }) => item.image_url)).toEqual(['a0', 'b0', 'c0', 'a1', 'c1']);
    expect(roundRobin(posts, 2).map(({ item }) => item.image_url)).toEqual(['a0', 'b0']);
    expect(roundRobin([], 5)).toEqual([]);
  });

  it('reads every post in one API call and labels each picture with its post', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/p1.jpg')]), post(P2, [image(0, 'https://scontent.xx.fbcdn.net/p2.jpg')], { post: facts(P2, { platform: 'INSTAGRAM', published_at: '2026-09-29T09:00:00.000Z' }) }));
    const result = await run({ post_ids: [P1, P2] });
    expect(context.execute).toHaveBeenCalledTimes(1);
    expect(context.execute).toHaveBeenCalledWith(SOCIAL_POSTS_MEDIA, { ids: [P1, P2], refresh: false });
    expect(labelsIn(result).slice(1)).toEqual([
      `Image 1 — post ${P1} · FACEBOOK · Duncit · published 2026-09-26 · media 1 of 1 (image) · 1080×1350`,
      `Image 2 — post ${P2} · INSTAGRAM · Duncit · published 2026-09-29 · media 1 of 1 (image) · 1080×1350`,
    ]);
    expect(dataOf(result)).toMatchObject({ requested: 2, images_returned: 2, max_images: 10, failed: [], skipped: [] });
    expect(dataOf(result).posts.map((row: { post_id: string; images: unknown[] }) => [row.post_id, row.images.length])).toEqual([
      [P1, 1],
      [P2, 1],
    ]);
  });

  it('answers in part: a post that cannot be read is listed under failed, the rest still come back', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/p1.jpg')]), failedPost(P2, 'NOT_FOUND', 'There is no social post with this id.'));
    const result = await run({ post_ids: [P1, P2] });
    expect(imagesIn(result)).toHaveLength(1);
    expect(dataOf(result).failed).toEqual([{ post_id: P2, code: 'NOT_FOUND', message: 'There is no social post with this id.' }]);
  });

  it('stops at max_images', async () => {
    answer(post(P1, [image(0, 'a'), image(1, 'b'), image(2, 'c')]), post(P2, [image(0, 'd'), image(1, 'e')]));
    expect(imagesIn(await run({ post_ids: [P1, P2], max_images: 3, resolution: 'thumbnail' }))).toHaveLength(3);
    expect(encode).toHaveBeenCalledWith(expect.any(Buffer), 'thumbnail');
  });

  it('fails with NO_MEDIA_RETRIEVED, listing each reason, when not one picture could be read', async () => {
    answer(failedPost(P1, 'NO_MEDIA', 'This post has no picture or video.'), post(P2, [image(0, 'https://scontent.xx.fbcdn.net/p2.jpg')]));
    download.mockRejectedValue(new MediaDownloadError('MEDIA_TIMEOUT', "Meta's CDN did not send the media in time."));
    await expect(run({ post_ids: [P1, P2] })).rejects.toMatchObject({
      extensions: { code: 'NO_MEDIA_RETRIEVED' },
      message: `No picture could be read. ${P1}: This post has no picture or video.; ${P2}: Meta's CDN did not send the media in time.`,
    });
  });

  it.each([
    ['no posts', { post_ids: [] }],
    ['more than 20 posts', { post_ids: Array.from({ length: 21 }, () => P1) }],
    ['more than 20 pictures', { post_ids: [P1], max_images: 21 }],
    ['a bad id among good ones', { post_ids: [P1, 'nope'] }],
  ])('refuses %s', async (_case, args) => {
    await expect(run(args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
  });

  it('reports an unexpected failure of one picture generically, without its internals', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/a.jpg'), image(1, 'https://scontent.xx.fbcdn.net/b.jpg')]));
    encode.mockRejectedValueOnce(new Error('vips_jpegload: segfault at 0x7f'));
    const result = await run({ post_ids: [P1] });
    expect(dataOf(result).skipped[0]).toEqual({ post_id: P1, media_index: 0, code: 'MEDIA_PROCESSING_FAILED', message: 'The media could not be prepared. The error has been logged for the Duncit team.' });
  });
});

describe('marketing_get_social_video_frames', () => {
  const run = (args: Record<string, unknown>) => getSocialVideoFramesTool.run(context, args);
  const reel = video(0, 'https://scontent.xx.fbcdn.net/cover.jpg', 'https://video.xx.fbcdn.net/teachers-day.mp4', 30);
  const stills = (count: number) => ({ duration: 30, frames: Array.from({ length: count }, (_, index) => ({ index, seconds: ((index + 0.5) * 30) / count, png: Buffer.from(`png-${index}`) })) });

  it('formats a timestamp as mm:ss.mmm', () => {
    expect(clock(0)).toBe('00:00.000');
    expect(clock(75.5)).toBe('01:15.500');
    expect(clock(9.0071)).toBe('00:09.007');
  });

  it('returns the cover, then each still labelled with where it sits in the video', async () => {
    answer(post(P1, [reel]));
    frames.mockResolvedValue(stills(5));
    const result = await run({ post_id: P1 });
    expect(withVideo).toHaveBeenCalledWith('https://video.xx.fbcdn.net/teachers-day.mp4', expect.any(Function));
    expect(frames).toHaveBeenCalledWith('/tmp/video.mp4', 5, 30);
    expect(imagesIn(result)).toHaveLength(6);
    const labels = labelsIn(result);
    expect(labels[1]).toMatch(/^Image 1 — video cover · post /);
    expect(labels[2]).toMatch(/^Image 2 — frame 1 of 5 at 00:03\.000 of 00:30\.000 · post /);
    expect(dataOf(result)).toMatchObject({
      media_index: 0,
      duration_seconds: 30,
      frame_count: 5,
      thumbnail: { image: 1, width: 1080 },
      url_refreshed: false,
    });
    expect(dataOf(result).frames[4]).toMatchObject({ image: 6, frame: 5, timestamp_seconds: 27, timestamp: '00:27.000' });
    expect(encode).toHaveBeenCalledWith(Buffer.from('png-0'), 'standard');
  });

  it('leaves the cover out when asked, and passes frame_count on', async () => {
    answer(post(P1, [reel]));
    frames.mockResolvedValue(stills(2));
    const result = await run({ post_id: P1, frame_count: 2, include_thumbnail: false });
    expect(imagesIn(result)).toHaveLength(2);
    expect(dataOf(result).thumbnail).toBeNull();
    expect(frames).toHaveBeenCalledWith('/tmp/video.mp4', 2, 30);
  });

  it('keeps going when the cover cannot be read, saying so', async () => {
    answer(post(P1, [reel]));
    frames.mockResolvedValue(stills(1));
    download.mockRejectedValueOnce(new MediaDownloadError('MEDIA_TIMEOUT', "Meta's CDN did not send the media in time."));
    const result = await run({ post_id: P1, frame_count: 1 });
    expect(dataOf(result).warnings).toEqual(["The cover could not be read: Meta's CDN did not send the media in time."]);
    expect(imagesIn(result)).toHaveLength(1);
  });

  it('picks the first video of a carousel, or the one media_index names', async () => {
    const carousel = [image(0, 'https://scontent.xx.fbcdn.net/a.jpg'), video(1, 'https://scontent.xx.fbcdn.net/c1.jpg', 'https://video.xx.fbcdn.net/1.mp4'), video(2, 'https://scontent.xx.fbcdn.net/c2.jpg', 'https://video.xx.fbcdn.net/2.mp4')];
    frames.mockResolvedValue(stills(1));
    answer(post(P1, carousel));
    await run({ post_id: P1, frame_count: 1, include_thumbnail: false });
    expect(withVideo).toHaveBeenLastCalledWith('https://video.xx.fbcdn.net/1.mp4', expect.any(Function));
    answer(post(P1, carousel));
    await run({ post_id: P1, frame_count: 1, include_thumbnail: false, media_index: 2 });
    expect(withVideo).toHaveBeenLastCalledWith('https://video.xx.fbcdn.net/2.mp4', expect.any(Function));
    answer(post(P1, carousel));
    await expect(run({ post_id: P1, media_index: 0 })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS', message: 'media_index: piece 0 is a picture, not a video.' });
  });

  it('answers NO_VIDEO for a post of pictures, and VIDEO_UNAVAILABLE for a reel whose file Meta withholds', async () => {
    answer(post(P1, [image(0, 'https://scontent.xx.fbcdn.net/a.jpg')]));
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ extensions: { code: 'NO_VIDEO' } });
    answer(post(P1, [video(0, 'https://scontent.xx.fbcdn.net/c.jpg', '')]));
    await expect(run({ post_id: P1 })).rejects.toMatchObject({ extensions: { code: 'VIDEO_UNAVAILABLE' } });
    expect(download).not.toHaveBeenCalled();
  });

  it('retries the video once on a fresh link when the first has expired', async () => {
    answer(post(P1, [reel]));
    answer(post(P1, [video(0, 'https://scontent.xx.fbcdn.net/cover.jpg', 'https://video.xx.fbcdn.net/fresh.mp4')]));
    withVideo.mockRejectedValueOnce(new MediaDownloadError('MEDIA_URL_EXPIRED', 'expired'));
    frames.mockResolvedValue(stills(1));
    const result = await run({ post_id: P1, frame_count: 1, include_thumbnail: false });
    expect(withVideo).toHaveBeenLastCalledWith('https://video.xx.fbcdn.net/fresh.mp4', expect.any(Function));
    expect(dataOf(result).url_refreshed).toBe(true);
  });

  it.each([
    ['a busy server', new VideoFrameError('VIDEO_FRAMES_BUSY', 'The server is reading other videos right now. Try again in a minute.'), 'VIDEO_FRAMES_BUSY'],
    ['a video too large to read', new MediaDownloadError('MEDIA_TOO_LARGE', 'The media is larger than 200 MB.'), 'MEDIA_TOO_LARGE'],
    ['an unreadable video', new VideoFrameError('VIDEO_UNREADABLE', 'The length of the video could not be read.'), 'VIDEO_UNREADABLE'],
  ])('reports %s with its code', async (_case, error, code) => {
    answer(post(P1, [reel]));
    withVideo.mockRejectedValueOnce(error);
    const failure = await run({ post_id: P1, include_thumbnail: false }).catch((caught: unknown) => caught);
    expect(failure).toBeInstanceOf(GraphQLError);
    expect(failure).toMatchObject({ message: error.message, extensions: { code } });
  });

  it.each([
    ['0 frames', { frame_count: 0 }],
    ['11 frames', { frame_count: 11 }],
    ['a fractional count', { frame_count: 2.5 }],
  ])('refuses %s', async (_case, args) => {
    await expect(run({ post_id: P1, ...args })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
  });
});
