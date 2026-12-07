// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { useGqlQuery } from '../src/react/useGqlQuery';
import { deferred, mockApi, ok, refused, URL } from '../src/testing';

const QUERY = 'query EarnRoleCategories($level: CategoryLevel!) { categories { id } }';

afterEach(() => vi.unstubAllGlobals());

describe('useGqlQuery', () => {
  it('sends nothing and holds no data while disabled', () => {
    const api = mockApi({});
    const { result } = renderHook(() => useGqlQuery(URL, QUERY, { level: 'SUB' }, false, 'fallback'));

    expect(result.current).toMatchObject({ data: null, loading: false, error: null });
    expect(api.calls).toEqual([]);
  });

  it('loads the data once enabled', async () => {
    const api = mockApi({ EarnRoleCategories: () => ok({ categories: [{ id: 'c1' }] }) });
    const { result } = renderHook(() => useGqlQuery(URL, QUERY, { level: 'SUPER' }, true, 'fallback'));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ categories: [{ id: 'c1' }] });
    expect(api.calls).toEqual([{ op: 'EarnRoleCategories', variables: { level: 'SUPER' } }]);
  });

  it("shows the server's refusal and loads again on reload", async () => {
    let fail = true;
    mockApi({ EarnRoleCategories: () => (fail ? refused('Categories are down') : ok({ categories: [] })) });
    const { result } = renderHook(() => useGqlQuery(URL, QUERY, {}, true, 'fallback'));

    await waitFor(() => expect(result.current.error).toBe('Categories are down'));
    fail = false;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toEqual({ categories: [] }));
    expect(result.current.error).toBeNull();
  });

  it('drops an answer that arrives after the visitor moved on', async () => {
    const slow = deferred<ReturnType<typeof ok>>();
    mockApi({ EarnRoleCategories: (variables) => (variables.parent_id === 'old' ? slow.promise : ok({ categories: [{ id: 'new' }] })) });
    const { result, rerender } = renderHook(({ parent }) => useGqlQuery(URL, QUERY, { parent_id: parent }, true, 'fallback'), {
      initialProps: { parent: 'old' },
    });

    rerender({ parent: 'current' });
    await waitFor(() => expect(result.current.data).toEqual({ categories: [{ id: 'new' }] }));
    await act(async () => {
      slow.resolve(ok({ categories: [{ id: 'old' }] }));
      await slow.promise;
    });
    expect(result.current.data).toEqual({ categories: [{ id: 'new' }] });
  });

  it('drops a late failure too, and clears the data when switched off', async () => {
    const slow = deferred<ReturnType<typeof refused>>();
    mockApi({ EarnRoleCategories: () => slow.promise });
    const { result, rerender } = renderHook(({ on }) => useGqlQuery(URL, QUERY, {}, on, 'fallback'), { initialProps: { on: true } });

    rerender({ on: false });
    await act(async () => {
      slow.resolve(refused('late'));
      await slow.promise;
    });
    expect(result.current).toMatchObject({ data: null, loading: false, error: null });
  });
});
