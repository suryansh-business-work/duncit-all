import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cachedPage, clearPages, type CachedPage } from '../page-cache';

const page = (html: string, over: Partial<CachedPage> = {}): CachedPage => ({ html, status: 200, rendered: true, ...over });
const ask = async (url: string, render: () => Promise<CachedPage>) => (await cachedPage(url, render)).html;
const answer = (html: string, over: Partial<CachedPage> = {}) => vi.fn(async () => page(html, over));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  clearPages();
  vi.useRealTimers();
});

describe('the memory of finished pages', () => {
  it('serves the next shopper the same page without rendering it again', async () => {
    const second = answer('two');
    expect(await ask('/', answer('one'))).toBe('one');
    expect(await ask('/', second)).toBe('one');
    expect(second).not.toHaveBeenCalled();
    expect(await ask('/deals', second)).toBe('two');
  });

  it('sends one past its freshness while a new one is made, and none that is old', async () => {
    await ask('/', answer('one'));
    vi.advanceTimersByTime(21_000);
    expect(await ask('/', answer('two'))).toBe('one');
    await vi.advanceTimersByTimeAsync(0);
    expect(await ask('/', answer('three'))).toBe('two');
    vi.advanceTimersByTime(121_000);
    expect(await ask('/', answer('four'))).toBe('four');
  });

  it('keeps the page it has when making a new one fails, and says so', async () => {
    const written = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    await ask('/', answer('one'));
    vi.advanceTimersByTime(21_000);
    expect(await ask('/', async () => Promise.reject(new Error('API down')))).toBe('one');
    await vi.advanceTimersByTimeAsync(0);
    expect(written).toHaveBeenCalledWith('page-refresh-failed / Error: API down\n');
    expect(await ask('/', answer('two'))).toBe('one');
    written.mockRestore();
  });

  it('makes a page once for everyone who asks meanwhile', async () => {
    const render = answer('one');
    expect(await Promise.all([ask('/', render), ask('/', render)])).toEqual(['one', 'one']);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('does not keep a shell, or a page that is gone', async () => {
    await ask('/', answer('shell', { rendered: false }));
    expect(await ask('/', answer('page'))).toBe('page');
    await ask('/p/gone', answer('gone', { status: 404 }));
    expect(await ask('/p/gone', answer('back'))).toBe('back');
  });

  it('forgets the page longest unused once it holds many', async () => {
    await ask('/first', answer('first'));
    await ask('/second', answer('second'));
    for (let n = 0; n < 298; n += 1) await ask(`/p/${n}`, answer('x'));
    await ask('/first', answer('again'));
    await ask('/one-more', answer('x'));
    expect(await ask('/first', answer('again'))).toBe('first');
    expect(await ask('/second', answer('made anew'))).toBe('made anew');
  });
});
