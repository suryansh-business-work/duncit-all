import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { CrmAppWaSafetyDocument } from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { RefreshSignal, useRefreshSignal } from '../refreshSignal';
import { useGqlQuery } from '../useGqlQuery';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A screen's refresh signal: each bump reads every query under it again, once. */

const request = gqlRequest as jest.Mock;
let signal = 0;
const Provider = ({ children }: Readonly<{ children: ReactNode }>) => (
  <RefreshSignal.Provider value={signal}>{children}</RefreshSignal.Provider>
);
const mount = (skip = false) =>
  renderHook(() => useGqlQuery(CrmAppWaSafetyDocument, { account_id: 'a' }, { skip }), {
    wrapper: Provider,
  });

beforeEach(() => {
  jest.clearAllMocks();
  signal = 3;
  request.mockResolvedValue({ waSafety: 'first' });
});

describe('RefreshSignal', () => {
  it('reads a query again when it is bumped, keeping the old answer meanwhile', async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.data).toEqual({ waSafety: 'first' }));
    // The signal it started under is not news.
    expect(request).toHaveBeenCalledTimes(1);
    let answer: (value: unknown) => void = () => undefined;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    signal = 4;
    rerender({});
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ data: { waSafety: 'first' }, loading: true });
    await act(async () => answer({ waSafety: 'second' }));
    expect(result.current).toMatchObject({ data: { waSafety: 'second' }, loading: false });
    rerender({});
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('leaves a query that is being held alone', () => {
    const { rerender } = mount(true);
    signal = 4;
    rerender({});
    expect(request).not.toHaveBeenCalled();
  });
});

describe('useRefreshSignal', () => {
  it('moves on each time it is bumped, with a bump that never changes', () => {
    const { result } = renderHook(() => useRefreshSignal());
    const [start, bump] = result.current;
    act(() => bump());
    act(() => bump());
    expect(result.current[0]).toBe(start + 2);
    expect(result.current[1]).toBe(bump);
  });
});
