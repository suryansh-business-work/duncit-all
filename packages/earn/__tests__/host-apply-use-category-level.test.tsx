/**
 * One taxonomy level's active categories, sorted for display (moved here from
 * mWeb's survey-gate suite with the hook).
 */
import type { ReactNode } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useCategoryLevel } from '../src/host-apply/useCategoryLevel';
import { CATEGORIES, type CategoryOption } from '../src/host-apply/queries';

const makeWrapper =
  (mocks: readonly MockedResponse[]) =>
  ({ children }: { children: ReactNode }) => (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      {children}
    </MockedProvider>
  );

const cat = (over: Partial<CategoryOption>): CategoryOption => ({
  id: 'x',
  name: 'X',
  level: 'SUPER',
  parent_id: null,
  is_active: true,
  sort_order: 0,
  ...over,
});

const superMock = (categories: CategoryOption[] | null): MockedResponse => ({
  request: { query: CATEGORIES, variables: { level: 'SUPER', parent_id: null } },
  result: { data: { categories } },
});

describe('useCategoryLevel', () => {
  it('fetches SUPER level with null parent, filters inactive, and sorts by sort_order then name', async () => {
    const { result } = renderHook(() => useCategoryLevel('SUPER', ''), {
      wrapper: makeWrapper([
        superMock([
          cat({ id: 'b', name: 'Bravo', sort_order: 2 }),
          cat({ id: 'a', name: 'Alpha', sort_order: 1 }),
          cat({ id: 'd', name: 'Delta', sort_order: 1 }),
          cat({ id: 'c', name: 'Charlie', sort_order: 1, is_active: false }),
        ]),
      ]),
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    // inactive 'Charlie' filtered out; sort_order 1 group sorted by name (Alpha, Delta), then Bravo
    expect(result.current.options.map((o) => o.id)).toEqual(['a', 'd', 'b']);
  });

  it('skips the query for non-SUPER level without a parentId and returns empty options', () => {
    const { result } = renderHook(() => useCategoryLevel('CATEGORY', ''), { wrapper: makeWrapper([]) });
    expect(result.current.loading).toBe(false);
    expect(result.current.options).toEqual([]);
  });

  it('fetches non-SUPER level using the provided parentId', async () => {
    const { result } = renderHook(() => useCategoryLevel('SUB', 'p1'), {
      wrapper: makeWrapper([
        {
          request: { query: CATEGORIES, variables: { level: 'SUB', parent_id: 'p1' } },
          result: { data: { categories: [cat({ id: 's1', name: 'Sub One', level: 'SUB', parent_id: 'p1' })] } },
        },
      ]),
    });

    await waitFor(() => expect(result.current.options).toHaveLength(1));
    expect(result.current.options[0].id).toBe('s1');
  });

  it('treats a missing sort_order as 0 on either side and keeps a category with no is_active flag', async () => {
    // The server sends null for an unset flag / order (the fields are nullable).
    const { result } = renderHook(() => useCategoryLevel('SUPER', ''), {
      wrapper: makeWrapper([
        {
          request: { query: CATEGORIES, variables: { level: 'SUPER', parent_id: null } },
          result: {
            data: {
              categories: [
                { id: 'late', name: 'Late', level: 'SUPER', parent_id: null, is_active: true, sort_order: 1 },
                { id: 'zero', name: 'Zero', level: 'SUPER', parent_id: null, is_active: null, sort_order: null },
                { id: 'nil', name: 'Nil', level: 'SUPER', parent_id: null, is_active: null, sort_order: null },
              ],
            },
          },
        },
      ]),
    });

    await waitFor(() => expect(result.current.options).toHaveLength(3));
    // Both unordered ones sort as 0, by name, ahead of the one at 1.
    expect(result.current.options.map((o) => o.id)).toEqual(['nil', 'zero', 'late']);
  });

  it('handles an empty categories payload', async () => {
    const { result } = renderHook(() => useCategoryLevel('SUPER', ''), { wrapper: makeWrapper([superMock(null)]) });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.options).toEqual([]);
  });
});
