/**
 * Downloading a post's picture or video from Meta's CDN and nowhere else:
 * HTTPS, a Meta CDN host, a public address (the shared SSRF rule), every
 * redirect hop checked before it is followed, a byte cap counted while
 * reading, picture or video types only, and an expired link said in words.
 * The fetch and the address check are faked.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@utils/open-graph', () => ({ isFetchable: jest.fn() }));

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GraphQLError } from 'graphql';
import { isFetchable } from '@utils/open-graph';
import { outboundFetch } from '@utils/outboundFetch';
import { DOWNLOAD_LIMITS, downloadMedia, downloadMediaToFile, MediaDownloadError, metaCdnUrl } from '../../social.media.download';

const mockFetch = outboundFetch as jest.Mock;
const fetchable = isFetchable as jest.Mock;
const IMAGE_URL = 'https://scontent-bom1-1.xx.fbcdn.net/v/t39/photo.jpg?oe=6A2B3C4D';

function answer(status: number, body: Uint8Array | null, headers: Record<string, string> = {}) {
  const stream = body
    ? new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(body);
          controller.close();
        },
      })
    : null;
  return new Response(stream, { status, headers });
}

const jpeg = (bytes = 64) => answer(200, new Uint8Array(bytes).fill(7), { 'content-type': 'image/jpeg' });
const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return error instanceof MediaDownloadError ? error.code : `not a MediaDownloadError: ${String(error)}`;
  }
};

beforeEach(() => {
  mockFetch.mockReset();
  fetchable.mockReset().mockResolvedValue(true);
});

describe('metaCdnUrl', () => {
  it.each([
    'https://scontent.xx.fbcdn.net/a.jpg',
    'https://fbcdn.net/a.jpg',
    'https://scontent.cdninstagram.com/a.jpg',
    'https://lookaside.fbsbx.com/a.jpg',
  ])('accepts %s', (url) => expect(metaCdnUrl(url).hostname).toBe(new URL(url).hostname));

  it.each([
    ['plain http', 'http://scontent.xx.fbcdn.net/a.jpg'],
    ['another host', 'https://example.com/a.jpg'],
    ['a look-alike suffix', 'https://evilfbcdn.net/a.jpg'],
    ['a Meta name inside another host', 'https://fbcdn.net.attacker.io/a.jpg'],
    ['credentials in the link', 'https://user:pass@scontent.xx.fbcdn.net/a.jpg'],
    ['an explicit port', 'https://scontent.xx.fbcdn.net:8443/a.jpg'],
    ['a private address', 'https://127.0.0.1/a.jpg'],
    ['the cloud metadata service', 'http://169.254.169.254/latest/meta-data'],
    ['not a URL at all', 'not a url'],
  ])('refuses %s', (_case, url) => {
    expect(() => metaCdnUrl(url)).toThrow(MediaDownloadError);
    try {
      metaCdnUrl(url);
    } catch (error) {
      expect((error as MediaDownloadError).code).toBe('MEDIA_HOST_NOT_ALLOWED');
    }
  });
});

describe('downloadMedia', () => {
  it('returns the bytes and type of a picture, asking without following redirects on its own', async () => {
    mockFetch.mockResolvedValueOnce(jpeg(128));
    const media = await downloadMedia(IMAGE_URL, 'IMAGE');
    expect(media.bytes).toHaveLength(128);
    expect(media.contentType).toBe('image/jpeg');
    expect(mockFetch).toHaveBeenCalledWith('Meta CDN', IMAGE_URL, expect.objectContaining({ redirect: 'manual', signal: expect.any(AbortSignal) }));
    expect(fetchable).toHaveBeenCalledWith(new URL(IMAGE_URL));
  });

  it('never requests a host on the list whose name resolves to a private address', async () => {
    fetchable.mockResolvedValueOnce(false);
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_HOST_NOT_ALLOWED');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('follows a redirect to another Meta CDN host, checking it first', async () => {
    mockFetch.mockResolvedValueOnce(answer(302, null, { location: 'https://scontent-del1-2.xx.fbcdn.net/moved.jpg' })).mockResolvedValueOnce(jpeg());
    await expect(downloadMedia(IMAGE_URL, 'IMAGE')).resolves.toMatchObject({ contentType: 'image/jpeg' });
    expect(mockFetch.mock.calls[1][1]).toBe('https://scontent-del1-2.xx.fbcdn.net/moved.jpg');
    expect(fetchable).toHaveBeenCalledTimes(2);
  });

  it('refuses a redirect off the Meta CDN without requesting it', async () => {
    mockFetch.mockResolvedValueOnce(answer(302, null, { location: 'http://169.254.169.254/latest/meta-data' }));
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_HOST_NOT_ALLOWED');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('gives up after three redirects', async () => {
    mockFetch.mockImplementation(async () => answer(301, null, { location: IMAGE_URL }));
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_FETCH_FAILED');
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it.each([403, 404, 410])('says HTTP %s means the link has expired or the media is gone', async (status) => {
    mockFetch.mockResolvedValueOnce(answer(status, new Uint8Array([1])));
    await expect(downloadMedia(IMAGE_URL, 'IMAGE')).rejects.toMatchObject({
      code: 'MEDIA_URL_EXPIRED',
      message: `Meta's CDN refused the link (HTTP ${status}): it has expired or the media was removed.`,
    });
  });

  it('reports any other failure status as a failed fetch', async () => {
    mockFetch.mockResolvedValueOnce(answer(503, null));
    await expect(downloadMedia(IMAGE_URL, 'IMAGE')).rejects.toMatchObject({ code: 'MEDIA_FETCH_FAILED', message: "Meta's CDN answered HTTP 503." });
  });

  it.each([
    ['an HTML page', 'IMAGE', 'text/html; charset=utf-8'],
    ['a video asked for as a picture', 'IMAGE', 'video/mp4'],
    ['a picture asked for as a video', 'VIDEO', 'image/jpeg'],
    ['no content type', 'IMAGE', ''],
  ] as const)('refuses %s', async (_case, type, contentType) => {
    mockFetch.mockResolvedValueOnce(answer(200, new Uint8Array([1]), contentType ? { 'content-type': contentType } : {}));
    expect(await codeOf(downloadMedia(IMAGE_URL, type))).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('refuses a declared size over the cap before reading the body', async () => {
    mockFetch.mockResolvedValueOnce(answer(200, new Uint8Array([1]), { 'content-type': 'image/png', 'content-length': String(DOWNLOAD_LIMITS.IMAGE.maxBytes + 1) }));
    await expect(downloadMedia(IMAGE_URL, 'IMAGE')).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE', message: 'The media is larger than 15 MB.' });
  });

  it('stops reading the moment the body passes the cap, whatever the headers said', async () => {
    const oversized = new Uint8Array(DOWNLOAD_LIMITS.IMAGE.maxBytes + 1);
    mockFetch.mockResolvedValueOnce(answer(200, oversized, { 'content-type': 'image/webp' }));
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_TOO_LARGE');
  });

  it('says a timeout is a timeout, whether before the headers (wrapped by outboundFetch) or while reading', async () => {
    mockFetch.mockRejectedValueOnce(new GraphQLError('Meta CDN is unreachable (The operation was aborted due to timeout)', { extensions: { code: 'BAD_GATEWAY', reason: 'The operation was aborted due to timeout' } }));
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_TIMEOUT');
    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    mockFetch.mockRejectedValueOnce(timeout);
    expect(await codeOf(downloadMedia(IMAGE_URL, 'IMAGE'))).toBe('MEDIA_TIMEOUT');
  });

  it('reports an unreachable CDN as a failed fetch in its own words', async () => {
    mockFetch.mockRejectedValueOnce(new GraphQLError('Meta CDN could not be found.', { extensions: { code: 'BAD_GATEWAY', reason: 'ENOTFOUND' } }));
    await expect(downloadMedia(IMAGE_URL, 'IMAGE')).rejects.toMatchObject({ code: 'MEDIA_FETCH_FAILED', message: 'Meta CDN could not be found.' });
  });
});

describe('downloadMediaToFile', () => {
  const VIDEO_URL = 'https://video-bom1-1.xx.fbcdn.net/o1/v/reel.mp4';
  let dir: string;

  beforeEach(async () => {
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'media-download-spec-'));
  });
  afterEach(async () => {
    await fs.promises.rm(dir, { recursive: true, force: true });
  });

  it('streams the video to the file and reports its size', async () => {
    const bytes = new Uint8Array(4096).fill(3);
    mockFetch.mockResolvedValueOnce(answer(200, bytes, { 'content-type': 'video/mp4' }));
    const file = path.join(dir, 'video.mp4');
    await expect(downloadMediaToFile(VIDEO_URL, 'VIDEO', file)).resolves.toEqual({ bytes: 4096, contentType: 'video/mp4' });
    expect((await fs.promises.readFile(file)).equals(Buffer.from(bytes))).toBe(true);
  });

  it('refuses a playlist posing as a video before writing anything', async () => {
    mockFetch.mockResolvedValueOnce(answer(200, new Uint8Array([1]), { 'content-type': 'application/vnd.apple.mpegurl' }));
    const file = path.join(dir, 'video.mp4');
    expect(await codeOf(downloadMediaToFile(VIDEO_URL, 'VIDEO', file))).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(fs.existsSync(file)).toBe(false);
  });
});
