// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_SCOPE } from '../src/flow';
import { useCategoryPicker } from '../src/react/useCategoryPicker';
import { CATS, copy, mockApi, ok, refused, SUBS, SUPERS, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

/** Answers each level from its parent the way the API would: Arts has Pottery, Pottery has Wheel throwing. */
const taxonomy = (children: Record<string, unknown[]> = { s1: CATS, c1: SUBS }) =>
  mockApi({
    EarnRoleCategories: (v) => ok({ categories: v.level === 'SUPER' ? SUPERS : (children[String(v.parent_id)] ?? []) }),
  });

const picker = (onContinue = vi.fn(), initial = EMPTY_SCOPE) => ({ onContinue, hook: renderHook(() => useCategoryPicker(URL, copy, initial, onContinue)) });

describe('useCategoryPicker', () => {
  it('reads the top level first, active ones in order, and nothing below until a parent is chosen', async () => {
    const api = taxonomy();
    const { result } = picker().hook;
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.supers.map((o) => o.id)).toEqual(['s1', 's2']);
    expect(result.current).toMatchObject({ cats: [], subs: [], failed: null, error: null });
    expect(api.calls).toEqual([{ op: 'EarnRoleCategories', variables: { level: 'SUPER', parent_id: null } }]);
  });

  it('opens the next level as each is picked and hands on the whole choice', async () => {
    taxonomy();
    const { onContinue, hook } = picker();
    const { result } = hook;
    act(() => result.current.pick('super_category_id', 's1'));
    await waitFor(() => expect(result.current.cats).toHaveLength(1));
    act(() => result.current.pick('category_id', 'c1'));
    await waitFor(() => expect(result.current.subs).toHaveLength(1));
    act(() => result.current.pick('sub_category_id', 'u1'));
    act(() => result.current.submit());
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's1', category_id: 'c1', sub_category_id: 'u1' });
    expect(result.current.error).toBeNull();
  });

  it('asks for the level still missing, and a new pick clears the ask', async () => {
    taxonomy();
    const { onContinue, hook } = picker();
    const { result } = hook;
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.submit());
    expect(result.current.error).toBe(copy.pickSuper);
    expect(onContinue).not.toHaveBeenCalled();

    act(() => result.current.pick('super_category_id', 's1'));
    expect(result.current.error).toBeNull();
    await waitFor(() => expect(result.current.cats).toHaveLength(1));
    act(() => result.current.submit());
    expect(result.current.error).toBe(copy.pickCategory);
  });

  it('lets a leaf category through without a sub level', async () => {
    taxonomy({ s2: [{ id: 'c9', name: 'Football', is_active: true, sort_order: 1 }] });
    const { onContinue, hook } = picker(vi.fn(), { super_category_id: 's2', category_id: 'c9', sub_category_id: '' });
    const { result } = hook;
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.submit());
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's2', category_id: 'c9', sub_category_id: '' });
  });

  it('reports a failed read and reads every level again on reload', async () => {
    let down = true;
    mockApi({ EarnRoleCategories: () => (down ? refused('Categories are down') : ok({ categories: SUPERS })) });
    const { result } = picker().hook;
    await waitFor(() => expect(result.current.failed).toBe('Categories are down'));
    down = false;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.supers).toHaveLength(2));
    expect(result.current.failed).toBeNull();
  });
});
