import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { SEARCH_DEBOUNCE_MS } from '@duncit/utils';

import { NearClubsDocument } from '@/graphql/search';
import { useNearClubIds } from '@/hooks/useNearClubIds';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const mount = () => renderHook((query: string) => useNearClubIds(query), { initialProps: '' });
const pause = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset().mockResolvedValue({ clubs: [{ id: 'c1' }] });
});
afterEach(() => jest.useRealTimers());

describe('useNearClubIds', () => {
  it('asks once typing pauses and answers with the clubs found', async () => {
    const { result, rerender } = mount();
    rerender('badm');
    rerender(' badmintan ');
    expect(result.current.size).toBe(0);
    await pause();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledWith(NearClubsDocument, { search: 'badmintan' });
    expect([...result.current]).toEqual(['c1']);
    // The answer belongs to that term alone.
    rerender('chess');
    expect(result.current.size).toBe(0);
  });

  it('asks nothing for one or two letters', async () => {
    const { rerender } = mount();
    rerender('ba');
    await pause();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('drops an answer that comes after the term changed', async () => {
    let answer: (data: unknown) => void = () => undefined;
    mockRequest.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { result, rerender } = mount();
    rerender('badminton');
    await pause();
    rerender('chess');
    await pause();
    await act(async () => answer({ clubs: [{ id: 'late' }] }));
    expect([...result.current]).toEqual(['c1']);
  });

  it('leaves the list as it is when the search fails', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    const { result, rerender } = mount();
    rerender('badminton');
    await pause();
    expect(result.current.size).toBe(0);
    expect(warn).toHaveBeenCalledWith('clubs', 'search', { error: expect.any(Error) });
    warn.mockRestore();
  });
});
