jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));

import { lookup } from 'node:dns/promises';
import { logs } from '@observability/log';
import { fetchPage, forgetRobots, parseRobots, readPolitely, robotsAllow, robotsMatch } from '../../competitor.web';

/**
 * Fetching a page somebody else chose: every hop checked, the body counted, the
 * failures quiet, and a site that says no in robots.txt left alone.
 */

const resolve = lookup as unknown as jest.Mock;
const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

type Routes = Record<string, () => Response>;
const html = (body: string, init: ResponseInit = {}) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });
const redirect = (location: string, status = 302) => new Response('moved', { status, headers: { location } });
const serve = (routes: Routes) => fetchMock.mockImplementation(async (url: URL) => (routes[url.toString()] ?? (() => html('missing', { status: 404 })))());
const asked = () => fetchMock.mock.calls.map(([url]) => String(url));

beforeAll(() => {
  globalThis.fetch = fetchMock as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  forgetRobots();
  fetchMock.mockReset();
  resolve.mockReset().mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
});

describe('reading one page', () => {
  it('answers its text, type, status and address, asked for as Duncit’s bot', async () => {
    serve({ 'https://misfits.in/': () => html('<p>Hi</p>') });
    const page = await fetchPage('https://misfits.in/');
    expect(page).toMatchObject({ status: 200, contentType: 'text/html; charset=utf-8', body: '<p>Hi</p>' });
    expect(page?.url.toString()).toBe('https://misfits.in/');
    const init = fetchMock.mock.calls[0][1];
    expect(init.redirect).toBe('manual');
    expect(init.headers['user-agent']).toContain('DuncitBot');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('answers a page that is missing as what it is, and one without a body as empty', async () => {
    serve({ 'https://misfits.in/empty': () => new Response(null, { status: 204 }) });
    expect(await fetchPage('https://misfits.in/gone')).toMatchObject({ status: 404, body: 'missing' });
    expect(await fetchPage('https://misfits.in/empty')).toMatchObject({ status: 204, body: '', contentType: '' });
  });

  it('follows a redirect to where it ends', async () => {
    serve({
      'https://misfits.in/': () => redirect('https://www.misfits.in/home', 301),
      'https://www.misfits.in/home': () => redirect('/welcome'),
      'https://www.misfits.in/welcome': () => html('Welcome'),
    });
    const page = await fetchPage('https://misfits.in/');
    expect([page?.url.toString(), page?.body]).toEqual(['https://www.misfits.in/welcome', 'Welcome']);
    expect(asked()).toHaveLength(3);
  });

  it('gives up after four redirects', async () => {
    fetchMock.mockImplementation(async (url: URL) => redirect(`/hop${Number(url.pathname.replace(/\D/g, '') || '0') + 1}`));
    expect(await fetchPage('https://misfits.in/')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('takes a redirect that says nowhere as the page itself', async () => {
    serve({ 'https://misfits.in/': () => html('odd', { status: 300 }) });
    expect(await fetchPage('https://misfits.in/')).toMatchObject({ status: 300, body: 'odd' });
  });

  it.each(['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data/', 'http://10.0.0.8/', 'https://server.internal/', 'https://user:pass@misfits.in/', 'ftp://misfits.in/'])('never asks for %s', async (address) => {
    expect(await fetchPage(address)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never follows a public name or a redirect to a private address', async () => {
    resolve.mockResolvedValueOnce([{ address: '192.168.1.4', family: 4 }]);
    expect(await fetchPage('https://sneaky.in/')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    serve({ 'https://misfits.in/': () => redirect('http://169.254.169.254/latest') });
    expect(await fetchPage('https://misfits.in/')).toBeNull();
    expect(asked()).toEqual(['https://misfits.in/']);
  });

  it('stops reading a page that is too long', async () => {
    const chunk = 'x'.repeat(600_000);
    let sent = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          sent += 1;
          controller.enqueue(new TextEncoder().encode(chunk));
        },
        cancel() {
          cancelled = true;
        },
      },
      { highWaterMark: 0 }
    );
    fetchMock.mockResolvedValue(new Response(body, { headers: { 'content-type': 'text/html' } }));
    const page = await fetchPage('https://misfits.in/');
    expect(page?.body).toHaveLength(1_800_000);
    expect(sent).toBe(3);
    expect(cancelled).toBe(true);
  });

  it('keeps what was read when the connection cannot be closed', async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode('y'.repeat(1_600_000)));
      },
      cancel() {
        throw new Error('already closed');
      },
    });
    fetchMock.mockResolvedValue(new Response(body));
    expect((await fetchPage('https://misfits.in/'))?.body).toHaveLength(1_600_000);
  });

  it('answers nothing when the network fails, and logs where', async () => {
    fetchMock.mockRejectedValue(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }) }));
    expect(await fetchPage('https://misfits.in/')).toBeNull();
    expect(warn).toHaveBeenLastCalledWith('competitors', 'fetchPage', expect.objectContaining({ host: 'misfits.in' }));
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'));
    expect(await fetchPage('https://misfits.in/')).toBeNull();
    expect(warn).toHaveBeenLastCalledWith('competitors', 'fetchPage', expect.objectContaining({ reason: 'timed out' }));
  });

  it('gives up on a site that does not answer in time', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementation((_url: URL, init: RequestInit) => new Promise((_done, fail) => init.signal?.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError')))));
      const read = fetchPage('https://slow.in/');
      await jest.advanceTimersByTimeAsync(11_999);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      expect(await read).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('robots.txt', () => {
  const rules = (text: string, path: string) => robotsAllow(parseRobots(text), path);

  it('groups the agents named in a row with the rules under them', () => {
    expect(parseRobots('User-agent: A\nUser-Agent: b # two\nDisallow: /x\nAllow: /x/y\n\nUser-agent: *\nDisallow: /z\nSitemap: https://a.in/s.xml')).toEqual([
      { agents: ['a', 'b'], rules: [{ allow: false, path: '/x' }, { allow: true, path: '/x/y' }] },
      { agents: ['*'], rules: [{ allow: false, path: '/z' }] },
    ]);
  });

  it('ends a group at an empty Disallow, which allows everything', () => {
    const open = 'User-agent: *\nDisallow:\n\nUser-agent: GPTBot\nDisallow: /';
    expect(parseRobots(open)).toEqual([
      { agents: ['*'], rules: [] },
      { agents: ['gptbot'], rules: [{ allow: false, path: '/' }] },
    ]);
    expect(rules(open, '/about')).toBe(true);
    expect(rules('User-agent: DuncitBot\nDisallow:\n\nUser-agent: *\nDisallow: /', '/about')).toBe(true);
    expect(rules('User-agent: GPTBot\nAllow:\nUser-agent: *\nDisallow: /', '/about')).toBe(false);
  });

  it('keeps naming agents across lines that are no rule', () => {
    expect(parseRobots('User-agent: a\nCrawl-delay: 5\n\n# and\nUser-agent: b\nDisallow: /x')).toEqual([{ agents: ['a', 'b'], rules: [{ allow: false, path: '/x' }] }]);
  });

  it('reads nothing from rules under no agent, blank lines and comments', () => {
    expect(parseRobots('Disallow: /x\n# a comment\n\nnonsense')).toEqual([]);
    expect(parseRobots('')).toEqual([]);
  });

  it('reads only the first two thousand lines', () => {
    expect(parseRobots(`${'# filler\n'.repeat(2000)}User-agent: *\nDisallow: /`)).toEqual([]);
  });

  it.each([
    ['/private', '/private/page', true],
    ['/private', '/public', false],
    ['/*.pdf', '/files/a.pdf', true],
    ['/*.pdf$', '/files/a.pdf', true],
    ['/*.pdf$', '/files/a.pdf?x=1', false],
    ['/a*c*e', '/abcde', true],
    ['/a*c*e', '/abde', false],
    ['/exact$', '/exact', true],
    ['/exact$', '/exactly', false],
    ['/*.php$', '/a.php/b.php', true],
    ['/*.php$', '/a.php/b.html', false],
    ['/a*a$', '/a', false],
    ['/a*a$', '/aa', true],
    ['/a*b*b$', '/a-b', false],
    ['/a*b*b$', '/a-b-b', true],
    ['/a*$', '/a/anything', true],
    ['$', '/', false],
    ['*', '/anything', true],
    ['private', '/private', false],
  ])('%s covers %s: %s', (rule, path, covers) => {
    expect(robotsMatch(rule, path)).toBe(covers);
  });

  it('lets the longest rule decide, and an allow win over a disallow as long', () => {
    const text = 'User-agent: *\nDisallow: /shop\nAllow: /shop/open\nDisallow: /same\nAllow: /same';
    expect(rules(text, '/shop/closed')).toBe(false);
    expect(rules(text, '/shop/open/1')).toBe(true);
    expect(rules(text, '/same')).toBe(true);
    expect(rules('User-agent: *\nAllow: /same\nDisallow: /same', '/same')).toBe(true);
    expect(rules(text, '/elsewhere')).toBe(true);
  });

  it('lets a group that names the bot decide instead of the one for everybody', () => {
    const text = 'User-agent: *\nDisallow: /\n\nUser-agent: DuncitBot\nDisallow: /secret';
    expect(rules(text, '/about')).toBe(true);
    expect(rules(text, '/secret/1')).toBe(false);
    expect(rules('User-agent: *\nDisallow: /secret\n\nUser-agent: DuncitBot\nDisallow: /', '/about')).toBe(false);
  });

  it('is not held by the rules of another bot', () => {
    expect(rules('User-agent: Googlebot\nDisallow: /', '/about')).toBe(true);
    expect(rules('User-agent:\nDisallow: /', '/about')).toBe(true);
  });
});

describe('reading politely', () => {
  const ROBOTS = 'https://misfits.in/robots.txt';

  it('reads a page its site allows, and asks for robots.txt once an hour', async () => {
    serve({ [ROBOTS]: () => html('User-agent: *\nDisallow: /admin'), 'https://misfits.in/a': () => html('A'), 'https://misfits.in/b': () => html('B') });
    expect(await readPolitely('https://misfits.in/a')).toMatchObject({ refused: false, page: { body: 'A' } });
    expect(await readPolitely('https://misfits.in/b')).toMatchObject({ refused: false, page: { body: 'B' } });
    expect(asked().filter((url) => url === ROBOTS)).toHaveLength(1);
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61 * 60_000);
    await readPolitely('https://misfits.in/a');
    later.mockRestore();
    expect(asked().filter((url) => url === ROBOTS)).toHaveLength(2);
  });

  it('leaves a page its site refuses, its query included, without asking for it', async () => {
    serve({ [ROBOTS]: () => html('User-agent: *\nDisallow: /*?private=') });
    expect(await readPolitely('https://misfits.in/a?private=1')).toEqual({ page: null, refused: true });
    expect(asked()).toEqual([ROBOTS]);
  });

  it('asks the robots.txt of every site a redirect leads to, and stops where one refuses', async () => {
    serve({
      'https://misfits.in/': () => redirect('https://www.misfits.in/home', 301),
      'https://www.misfits.in/robots.txt': () => html('User-agent: *\nDisallow: /'),
      'https://www.misfits.in/home': () => html('Not for bots'),
    });
    expect(await readPolitely('https://misfits.in/')).toEqual({ page: null, refused: true });
    expect(asked()).toEqual([ROBOTS, 'https://misfits.in/', 'https://www.misfits.in/robots.txt']);
  });

  it('follows a redirect to a page the next site allows, and to another page of the same one', async () => {
    serve({
      'https://misfits.in/': () => redirect('/en/'),
      'https://misfits.in/en/': () => redirect('https://www.misfits.in/home'),
      'https://www.misfits.in/robots.txt': () => html('User-agent: *\nDisallow: /admin'),
      'https://www.misfits.in/home': () => html('Home'),
    });
    expect(await readPolitely('https://misfits.in/')).toMatchObject({ refused: false, page: { body: 'Home' } });
    serve({ [ROBOTS]: () => html('User-agent: *\nDisallow: /en/'), 'https://misfits.in/': () => redirect('/en/') });
    forgetRobots();
    expect(await readPolitely('https://misfits.in/')).toEqual({ page: null, refused: true });
  });

  it('never asks the robots.txt of a private address', async () => {
    serve({ 'https://misfits.in/': () => redirect('http://169.254.169.254/latest') });
    expect(await readPolitely('https://misfits.in/')).toEqual({ page: null, refused: false });
    expect(asked()).toEqual([ROBOTS, 'https://misfits.in/']);
  });

  it('reads a site that has no robots.txt, and answers no page when the site is down', async () => {
    serve({ 'https://misfits.in/a': () => html('A') });
    expect(await readPolitely('https://misfits.in/a')).toMatchObject({ refused: false, page: { body: 'A' } });
    fetchMock.mockReset().mockRejectedValue(new TypeError('fetch failed'));
    expect(await readPolitely('https://down.in/a')).toEqual({ page: null, refused: false });
  });

  it('forgets what it kept once too many sites were read', async () => {
    serve({});
    for (let site = 0; site < 502; site += 1) await readPolitely(`https://site${site}.in/`);
    const before = fetchMock.mock.calls.length;
    await readPolitely('https://site501.in/');
    expect(fetchMock).toHaveBeenCalledTimes(before + 1);
    await readPolitely('https://site0.in/');
    expect(fetchMock).toHaveBeenCalledTimes(before + 3);
  });
});
