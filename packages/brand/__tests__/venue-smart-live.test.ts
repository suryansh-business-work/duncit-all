import { afterEach, describe, expect, it, vi } from 'vitest';
import { VENUE_SMART_REFRESH_MS, createVenueSmartLive, markedPageReader, type VenueSmartFlagsAnswer } from '../src/venue-smart-live';

/** Venue Studio's list as the build writes it: its own feature, then two Venue Smart lines. */
const PAGE = [
  '<ul data-app-slot="highlights">',
  '<li class="flex">Publish your space</li>',
  '<li data-venue-smart="venue_smart_pos" class="flex">Take orders at the counter</li>',
  '<li data-venue-smart="venue_smart_footfall" class="flex">Count visitors at the door</li>',
  '</ul>',
].join('');
const ONLY_OWN = '<ul data-app-slot="highlights"><li class="flex">Publish your space</li></ul>';

const answer = (flags: { key: string; enabled: boolean }[] | null, codes: string[] = []): VenueSmartFlagsAnswer => ({
  data: { publicFeatureFlags: flags },
  codes,
});

const setup = (...answers: (VenueSmartFlagsAnswer | null | Error)[]) => {
  const ask = vi.fn(async (_query: string): Promise<VenueSmartFlagsAnswer | null> => {
    const next = answers.shift() ?? null;
    if (next instanceof Error) throw next;
    return next;
  });
  const warn = vi.fn();
  return { ask, warn, live: createVenueSmartLive({ ask, warn }) };
};

afterEach(() => {
  vi.useRealTimers();
});

describe('createVenueSmartLive', () => {
  it('hides every line while no flag list has been read', () => {
    const { live, ask } = setup();
    expect(live.filter(PAGE)).toBe(ONLY_OWN);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks for the public flags and then shows only the lines switched on', async () => {
    const { live, ask, warn } = setup(answer([{ key: 'venue_smart_pos', enabled: true }, { key: 'venue_smart_footfall', enabled: false }]));
    await expect(live.refresh()).resolves.toBe(true);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('publicFeatureFlags { key enabled }'));
    expect(live.filter(PAGE)).toContain('Take orders at the counter');
    expect(live.filter(PAGE)).not.toContain('Count visitors at the door');
    expect(warn).not.toHaveBeenCalled();
  });

  it('follows a flag flip on the next refresh', async () => {
    const { live } = setup(answer([{ key: 'venue_smart_pos', enabled: true }]), answer([{ key: 'venue_smart_pos', enabled: false }]));
    await live.refresh();
    expect(live.filter(PAGE)).toContain('Take orders at the counter');
    await live.refresh();
    expect(live.filter(PAGE)).toBe(ONLY_OWN);
  });

  it.each([
    ['the API could not be asked', null, { codes: [] }],
    ['the API named an error', answer(null, ['INTERNAL_SERVER_ERROR']), { codes: ['INTERNAL_SERVER_ERROR'] }],
    ['the answer carried no list', { data: null, codes: [] }, { codes: [] }],
    ['the request threw', new Error('socket hang up'), { error: 'Error: socket hang up' }],
  ])('keeps the last good list and logs it when %s', async (_case, failure, details) => {
    const { live, warn } = setup(answer([{ key: 'venue_smart_footfall', enabled: true }]), failure);
    await live.refresh();
    await expect(live.refresh()).resolves.toBe(false);
    expect(live.filter(PAGE)).toContain('Count visitors at the door');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the last good list stays'), { everLoaded: true, ...details });
  });

  it('keeps every line hidden when the first read fails', async () => {
    const { live, warn } = setup(null);
    await expect(live.refresh()).resolves.toBe(false);
    expect(live.filter(PAGE)).toBe(ONLY_OWN);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { everLoaded: false, codes: [] });
  });

  it('returns a page without markers unchanged', async () => {
    const { live } = setup(answer([]));
    await live.refresh();
    const html = '<main><h1>About Duncit</h1></main>';
    expect(live.filter(html)).toBe(html);
  });
});

describe('keepFresh', () => {
  it('refreshes every 30 seconds', () => {
    expect(VENUE_SMART_REFRESH_MS).toBe(30_000);
  });

  it('reads at once and then on every interval until stopped', async () => {
    vi.useFakeTimers();
    const { live, ask } = setup(answer([]), answer([{ key: 'venue_smart_pos', enabled: true }]));
    const stop = live.keepFresh({ GRAPHQL_URL: 'https://api.example.test/graphql' }, 1000);
    expect(ask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(live.filter(PAGE)).toContain('Take orders at the counter');
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('uses the default interval and the process environment when given none', async () => {
    vi.useFakeTimers();
    vi.stubEnv('GRAPHQL_URL', 'https://api.example.test/graphql');
    const { live, ask } = setup();
    const stop = live.keepFresh();
    await vi.advanceTimersByTimeAsync(VENUE_SMART_REFRESH_MS);
    expect(ask).toHaveBeenCalledTimes(2);
    stop();
    vi.unstubAllEnvs();
  });

  it('asks nothing without a GraphQL endpoint, says so once and keeps every line hidden', () => {
    const { live, ask, warn } = setup();
    const stop = live.keepFresh({});
    expect(ask).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no GraphQL endpoint'), {});
    expect(live.filter(PAGE)).toBe(ONLY_OWN);
    expect(stop()).toBeUndefined();
  });
});

describe('markedPageReader', () => {
  it('returns a marked page and reads each file once', () => {
    const read = vi.fn(() => PAGE);
    const page = markedPageReader(read);
    expect(page('/dist/apps/venue-studio/index.html')).toBe(PAGE);
    expect(page('/dist/apps/venue-studio/index.html')).toBe(PAGE);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('returns null for a page without markers, also on later requests, so it streams as built', () => {
    const read = vi.fn(() => '<main>About</main>');
    const page = markedPageReader(read);
    expect(page('/dist/about/index.html')).toBeNull();
    expect(page('/dist/about/index.html')).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('never reads a file that is not a page', () => {
    const read = vi.fn(() => PAGE);
    expect(markedPageReader(read)('/dist/_astro/app.js')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});
