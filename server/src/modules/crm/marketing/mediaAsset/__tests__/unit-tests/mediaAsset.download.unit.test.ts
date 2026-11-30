/**
 * Downloading an image from a link somebody gave: https only, every hop
 * checked against the private ranges before it is requested, a byte cap that
 * holds even when the server lies about the length, and plain refusals.
 */
jest.mock('@utils/open-graph', () => ({ isFetchable: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

import { isFetchable } from '@utils/open-graph';
import { logs } from '@observability/log';
import { downloadPublicImage, httpsUrl } from '../../mediaAsset.download';

const fetchable = isFetchable as jest.MockedFunction<typeof isFetchable>;
const fetchMock = jest.fn();
const realFetch = globalThis.fetch;

const image = (bytes = 8, headers: Record<string, string> = {}) =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { 'content-type': 'image/png', ...headers } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

beforeEach(() => {
  fetchable.mockReset().mockResolvedValue(true);
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

const url = (raw: string) => new URL(raw);

describe('httpsUrl', () => {
  it('takes an https link', () => {
    expect(httpsUrl(' https://cdn.example.com/a.png ').href).toBe('https://cdn.example.com/a.png');
  });

  it.each(['http://cdn.example.com/a.png', 'ftp://x/a.png', 'not a link', 'https://user:pass@cdn.example.com/a.png'])('refuses %s', (raw) => {
    expect(() => httpsUrl(raw)).toThrow('url: Give an https link to an image.');
  });
});

describe('downloadPublicImage', () => {
  it('downloads a public image with its type', async () => {
    fetchMock.mockResolvedValueOnce(image(12, { 'content-type': 'image/png; charset=binary' }));
    const got = await downloadPublicImage(url('https://cdn.example.com/a.png'));
    expect(got.bytes).toHaveLength(12);
    expect(got.content_type).toBe('image/png');
    expect(fetchMock).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: 'manual' }));
  });

  it('refuses a private address before requesting it', async () => {
    fetchable.mockResolvedValueOnce(false);
    await expect(downloadPublicImage(url('https://intranet.local/a.png'))).rejects.toThrow('url: That link points somewhere the server may not download from.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks every redirect hop, and refuses one that lands on a private address', async () => {
    fetchMock.mockResolvedValueOnce(redirect('https://10.0.0.5/secret.png'));
    fetchable.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(downloadPublicImage(url('https://cdn.example.com/a.png'))).rejects.toThrow('may not download from');
    expect(fetchable).toHaveBeenLastCalledWith(new URL('https://10.0.0.5/secret.png'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect down to plain http', async () => {
    fetchMock.mockResolvedValueOnce(redirect('http://cdn.example.com/a.png'));
    await expect(downloadPublicImage(url('https://cdn.example.com/a.png'))).rejects.toThrow('may not download from');
  });

  it('follows a relative redirect to the image', async () => {
    fetchMock.mockResolvedValueOnce(redirect('/real.png')).mockResolvedValueOnce(image(4));
    const got = await downloadPublicImage(url('https://cdn.example.com/a.png'));
    expect(got.bytes).toHaveLength(4);
    expect(fetchMock.mock.calls[1][0]).toEqual(new URL('https://cdn.example.com/real.png'));
  });

  it('gives up after three redirects', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(redirect('https://cdn.example.com/next.png')));
    await expect(downloadPublicImage(url('https://cdn.example.com/a.png'))).rejects.toThrow('url: The link redirects too many times.');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each([
    ['text/html', 200, 'url: The link is not a PNG, JPEG, WebP or GIF image.'],
    ['image/svg+xml', 200, 'url: The link is not a PNG, JPEG, WebP or GIF image.'],
    ['image/png', 404, 'url: The link answered 404, not an image.'],
  ])('refuses a %s answer with status %d', async (type, status, message) => {
    fetchMock.mockResolvedValueOnce(new Response('x', { status, headers: { 'content-type': type } }));
    await expect(downloadPublicImage(url('https://cdn.example.com/a'))).rejects.toThrow(message);
  });

  it('refuses an answer that does not say what it is', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    await expect(downloadPublicImage(url('https://cdn.example.com/a'))).rejects.toThrow('url: The link is not a PNG, JPEG, WebP or GIF image.');
  });

  it('refuses a declared length over 10 MB without reading it', async () => {
    fetchMock.mockResolvedValueOnce(image(4, { 'content-length': String(11 * 1024 * 1024) }));
    await expect(downloadPublicImage(url('https://cdn.example.com/a.png'))).rejects.toThrow('url: The image is larger than 10 MB.');
  });

  it('stops reading once the bytes pass 10 MB, whatever the length said', async () => {
    const chunk = new Uint8Array(4 * 1024 * 1024);
    const body = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 3; i += 1) controller.enqueue(chunk);
        controller.close();
      },
    });
    fetchMock.mockResolvedValueOnce(new Response(body, { headers: { 'content-type': 'image/jpeg' } }));
    await expect(downloadPublicImage(url('https://cdn.example.com/a.jpg'))).rejects.toThrow('larger than 10 MB');
  });

  it('reads an empty answer as an empty file (the image check refuses it next)', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200, headers: { 'content-type': 'image/gif' } }));
    expect((await downloadPublicImage(url('https://cdn.example.com/empty.gif'))).bytes).toHaveLength(0);
  });

  it('aborts a site that has not answered after 8 seconds', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(
        (_url: URL, init: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
          })
      );
      const pending = downloadPublicImage(url('https://slow.example.com/a.png')).catch((error: unknown) => error);
      await jest.advanceTimersByTimeAsync(7999);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(await pending).toMatchObject({ message: 'url: The image could not be downloaded: the site did not answer in time.' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('says a site did not answer in time when the request is aborted', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    fetchMock.mockRejectedValueOnce(abort);
    await expect(downloadPublicImage(url('https://slow.example.com/a.png'))).rejects.toThrow('url: The image could not be downloaded: the site did not answer in time.');
    expect(logs.server.warn).toHaveBeenCalledWith('media-library', 'download', expect.objectContaining({ host: 'slow.example.com' }));
  });

  it('turns a transport failure into the reason in words', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }) }));
    await expect(downloadPublicImage(url('https://gone.example.com/a.png'))).rejects.toThrow('the site could not be found.');
  });

  it('says could not be reached for any other failure', async () => {
    fetchable.mockRejectedValueOnce(new Error('dns exploded'));
    await expect(downloadPublicImage(url('https://odd.example.com/a.png'))).rejects.toThrow('the site could not be reached.');
  });
});
