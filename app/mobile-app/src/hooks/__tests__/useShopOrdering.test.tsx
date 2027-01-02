import { renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { SHOP_ORDERING_OPEN } from '@duncit/utils';

import { PodShopOrderingDocument } from '@/graphql/shop';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

describe('useShopOrdering', () => {
  it('is open until the server answers, then follows the answer', async () => {
    const answer = { open: false, closed_product_ids: [] };
    mockRequest.mockResolvedValue({ podShopOrdering: answer });
    const { result } = renderHook(() => useShopOrdering());
    expect(result.current).toEqual(SHOP_ORDERING_OPEN);
    await waitFor(() => expect(result.current).toEqual(answer));
    expect(mockRequest).toHaveBeenCalledWith(PodShopOrderingDocument, undefined, { auth: true });
  });

  it('stays open and logs when the question fails', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    mockRequest.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useShopOrdering());
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith('useShopOrdering', 'load', expect.anything()),
    );
    expect(result.current).toEqual(SHOP_ORDERING_OPEN);
    error.mockRestore();
  });

  it('stays open when the answer is empty', async () => {
    mockRequest.mockResolvedValue({});
    const { result, unmount } = renderHook(() => useShopOrdering());
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(result.current).toEqual(SHOP_ORDERING_OPEN);
    unmount();
  });
});
