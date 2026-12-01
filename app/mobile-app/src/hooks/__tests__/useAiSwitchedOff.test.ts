import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useAiSwitchedOff } from '@/hooks/useAiSwitchedOff';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = jest.mocked(graphqlRequest);

describe('useAiSwitchedOff', () => {
  it('is true once the server says so', async () => {
    request.mockResolvedValue({ myAiSwitchedOff: true });
    const { result } = renderHook(() => useAiSwitchedOff());
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('stays false when it could not be read', async () => {
    request.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useAiSwitchedOff());
    await act(async () => undefined);
    expect(result.current).toBe(false);
  });

  it('leaves a screen that was left alone', async () => {
    let answer: (data: { myAiSwitchedOff: boolean }) => void = () => undefined;
    request.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve as typeof answer;
      }),
    );
    const { result, unmount } = renderHook(() => useAiSwitchedOff());
    unmount();
    await act(async () => answer({ myAiSwitchedOff: true }));
    expect(result.current).toBe(false);
  });
});
