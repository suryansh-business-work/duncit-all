// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSlotPicker } from '../src/react/useSlotPicker';
import { copy, mockApi, ok, refused, SLOTS, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

const FREE = SLOTS[0].start_at;
const TAKEN = SLOTS[1].start_at;

function slots(value = '') {
  const onPick = vi.fn();
  return { onPick, hook: renderHook(() => useSlotPicker(URL, 'VENUE', value, copy, onPick)) };
}

describe('useSlotPicker', () => {
  it("reads this kind's slots and opens on the first day with a free time", async () => {
    const api = mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { result } = slots().hook;
    expect(result.current.query.loading).toBe(true);
    await waitFor(() => expect(result.current.query.loading).toBe(false));
    expect(api.calls).toEqual([{ op: 'EarnRoleSlots', variables: { kind: 'VENUE' } }]);
    expect(result.current.days).toHaveLength(3);
    expect(result.current.day?.key).toBe(result.current.days[0].key);
    expect(result.current.picked).toBe('');
  });

  it('shows the day picked, and hands on a free time', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { onPick, hook } = slots();
    const { result } = hook;
    await waitFor(() => expect(result.current.days).toHaveLength(3));
    act(() => result.current.pickDay(result.current.days[1].key));
    expect(result.current.day?.key).toBe(result.current.days[1].key);
    act(() => result.current.pickSlot(FREE));
    act(() => result.current.submit());
    expect(onPick).toHaveBeenCalledWith(FREE);
  });

  it('asks for a time when none is picked or the picked one is taken, and a new pick clears the ask', async () => {
    mockApi({ EarnRoleSlots: () => ok({ meetingSlots: SLOTS }) });
    const { onPick, hook } = slots(TAKEN);
    const { result } = hook;
    await waitFor(() => expect(result.current.days).toHaveLength(3));
    expect(result.current.picked).toBe(TAKEN);
    act(() => result.current.submit());
    expect(result.current.error).toBe(copy.pickSlot);
    expect(onPick).not.toHaveBeenCalled();

    act(() => result.current.pickSlot(FREE));
    expect(result.current.error).toBeNull();
    act(() => result.current.submit());
    act(() => result.current.pickDay(result.current.days[0].key));
    expect(result.current.error).toBeNull();
  });

  it('shows no day when nothing is open, and the read failure when the read fails', async () => {
    let down = false;
    mockApi({ EarnRoleSlots: () => (down ? refused('Slots are down') : ok({ meetingSlots: [] })) });
    const first = slots().hook;
    await waitFor(() => expect(first.result.current.query.loading).toBe(false));
    expect(first.result.current.day).toBeNull();

    down = true;
    act(() => first.result.current.query.reload());
    await waitFor(() => expect(first.result.current.query.error).toBe('Slots are down'));
  });
});
