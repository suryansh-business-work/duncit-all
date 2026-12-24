import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryCache, type ApolloClient } from '@apollo/client';
import { markCompleted, refreshLearningLists } from '../../../src/lib/cache';
import { LEARNING_PORTAL_LOGGER } from '../../../src/lib/learning';

function cacheWith(row: Record<string, unknown>) {
  const cache = new InMemoryCache();
  cache.restore({ 'Tutorial:a': { __typename: 'Tutorial', id: 'a', ...row } });
  return cache;
}

describe('markCompleted', () => {
  it('ticks a video as watched and completed in the cache, keeping the rest of its progress', () => {
    const cache = cacheWith({ watched_by_me: false, my_progress: { position_sec: 10, completed: false } });

    markCompleted(cache, 'a');

    const stored = cache.extract()['Tutorial:a'] as Record<string, unknown>;
    expect(stored.watched_by_me).toBe(true);
    expect(stored.my_progress).toEqual({ position_sec: 10, completed: true });
  });

  it('leaves progress empty when the video had none, and still ticks it watched', () => {
    const cache = cacheWith({ watched_by_me: false, my_progress: null });

    markCompleted(cache, 'a');

    const stored = cache.extract()['Tutorial:a'] as Record<string, unknown>;
    expect(stored.watched_by_me).toBe(true);
    expect(stored.my_progress).toBeNull();
  });
});

const clientWith = (refetchQueries: () => Promise<unknown>) => ({ refetchQueries }) as unknown as Pick<ApolloClient, 'refetchQueries'>;

describe('refreshLearningLists', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks every list on show again', () => {
    const refetchQueries = vi.fn(() => Promise.resolve([]));

    refreshLearningLists(clientWith(refetchQueries));

    expect(refetchQueries).toHaveBeenCalledTimes(1);
    expect(refetchQueries).toHaveBeenCalledWith({ include: 'active' });
  });

  it('logs why the lists could not be refreshed instead of dropping it', async () => {
    const error = vi.spyOn(LEARNING_PORTAL_LOGGER, 'error').mockImplementation(() => undefined);
    const offline = new Error('offline');

    refreshLearningLists(clientWith(() => Promise.reject(offline)));

    await vi.waitFor(() => expect(error).toHaveBeenCalledWith('LearningCache', 'refreshLists', { error: offline }));
  });
});
