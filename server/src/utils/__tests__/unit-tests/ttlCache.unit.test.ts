import { ttlCache } from '../../ttlCache';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('ttlCache', () => {
  it('answers from what it holds until the time is up, then asks again', async () => {
    const cache = ttlCache<number>(1_000, 10);
    const load = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    await expect(cache.get('a', load)).resolves.toBe(1);
    jest.advanceTimersByTime(999);
    await expect(cache.get('a', load)).resolves.toBe(1);
    jest.advanceTimersByTime(1);
    await expect(cache.get('a', load)).resolves.toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one answer between callers that ask while it is in flight', async () => {
    const cache = ttlCache<string>(1_000, 10);
    const load = jest.fn(() => Promise.resolve('x'));
    const both = [cache.get('a', load), cache.get('a', load)];
    await expect(Promise.all(both)).resolves.toEqual(['x', 'x']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps each key apart', async () => {
    const cache = ttlCache<string>(1_000, 10);
    await cache.get('a', () => Promise.resolve('A'));
    await expect(cache.get('b', () => Promise.resolve('B'))).resolves.toBe('B');
    await expect(cache.get('a', () => Promise.reject(new Error('asked again')))).resolves.toBe('A');
  });

  it('never keeps a failure', async () => {
    const cache = ttlCache<string>(1_000, 10);
    await expect(cache.get('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    await expect(cache.get('a', () => Promise.resolve('up'))).resolves.toBe('up');
  });

  it('does not let a late failure drop the newer answer under the same key', async () => {
    const cache = ttlCache<string>(1_000, 10);
    let fail: (reason: Error) => void = () => undefined;
    const slow = cache.get('a', () => new Promise<string>((_resolve, reject) => { fail = reject; }));
    cache.forget('a');
    await cache.get('a', () => Promise.resolve('newer'));
    fail(new Error('late'));
    await expect(slow).rejects.toThrow('late');
    await expect(cache.get('a', () => Promise.resolve('asked again'))).resolves.toBe('newer');
  });

  it('forgets one key on request', async () => {
    const cache = ttlCache<string>(1_000, 10);
    await cache.get('a', () => Promise.resolve('old'));
    cache.forget('a');
    await expect(cache.get('a', () => Promise.resolve('new'))).resolves.toBe('new');
  });

  it('drops the oldest answer past its limit, counting a refreshed one as new', async () => {
    const cache = ttlCache<string>(1_000, 2);
    await cache.get('a', () => Promise.resolve('a1'));
    await cache.get('b', () => Promise.resolve('b1'));
    cache.forget('a');
    await cache.get('a', () => Promise.resolve('a2'));
    await cache.get('c', () => Promise.resolve('c1'));
    await expect(cache.get('a', () => Promise.resolve('asked again'))).resolves.toBe('a2');
    await expect(cache.get('b', () => Promise.resolve('b2'))).resolves.toBe('b2');
  });
});
