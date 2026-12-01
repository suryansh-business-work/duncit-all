import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { apollo } = vi.hoisted(() => ({ apollo: { useQuery: vi.fn(), useMutation: vi.fn() } }));
vi.mock('@apollo/client/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client/react')>()), ...apollo }));

import { MY_AI_SWITCHED_OFF, MY_AI_USAGE, REQUEST_MORE_AI_USAGE, useAiSwitchedOff, useMyAiUsage, useRequestAiUsage } from '../src';

beforeEach(() => {
  apollo.useQuery.mockReset();
  apollo.useMutation.mockReset();
});

describe('useMyAiUsage', () => {
  it('hands out the person’s usage, and reads it again without throwing when that fails', () => {
    const refetch = vi.fn().mockRejectedValue(new Error('offline'));
    apollo.useQuery.mockReturnValue({ data: { myAiUsage: { percent: 20 } }, loading: false, refetch });
    const { result } = renderHook(() => useMyAiUsage());
    expect(result.current.usage).toEqual({ percent: 20 });
    expect(apollo.useQuery).toHaveBeenCalledWith(MY_AI_USAGE, { fetchPolicy: 'cache-and-network' });
    act(() => result.current.retry());
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('has nothing while it loads', () => {
    apollo.useQuery.mockReturnValue({ data: undefined, loading: true, refetch: vi.fn() });
    const { result } = renderHook(() => useMyAiUsage());
    expect(result.current).toMatchObject({ usage: undefined, loading: true });
  });
});

describe('useAiSwitchedOff', () => {
  it('is off only when the server says so', () => {
    apollo.useQuery.mockReturnValueOnce({ data: undefined }).mockReturnValueOnce({ data: { myAiSwitchedOff: false } }).mockReturnValueOnce({ data: { myAiSwitchedOff: true } });
    const { result, rerender } = renderHook(() => useAiSwitchedOff());
    expect(result.current).toBe(false);
    rerender();
    expect(result.current).toBe(false);
    rerender();
    expect(result.current).toBe(true);
    expect(apollo.useQuery).toHaveBeenLastCalledWith(MY_AI_SWITCHED_OFF, { fetchPolicy: 'cache-and-network' });
  });
});

describe('useRequestAiUsage', () => {
  it('sends the request, reads the usage again and passes a refusal on', async () => {
    const send = vi.fn().mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(new Error('No'));
    apollo.useMutation.mockReturnValue([send]);
    const { result } = renderHook(() => useRequestAiUsage());
    const input = { amount_usd: 5, reason: 'Writing the December campaign' };
    await result.current(input);
    expect(apollo.useMutation).toHaveBeenCalledWith(REQUEST_MORE_AI_USAGE, { refetchQueries: [{ query: MY_AI_USAGE }] });
    expect(send).toHaveBeenCalledWith({ variables: { input } });
    await expect(result.current(input)).rejects.toThrow('No');
  });
});
