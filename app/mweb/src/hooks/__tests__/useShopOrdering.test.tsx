import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { SHOP_ORDERING_OPEN } from '@duncit/utils';
import { POD_SHOP_ORDERING, useShopOrdering } from '../useShopOrdering';

const run = (mocks: MockedResponse[]) =>
  renderHook(() => useShopOrdering(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
        {children}
      </MockedProvider>
    ),
  });

describe('useShopOrdering', () => {
  it('is open until the server answers, then follows the answer', async () => {
    const answer = { __typename: 'PodShopOrdering', open: false, closed_product_ids: [] };
    const { result } = run([{ request: { query: POD_SHOP_ORDERING }, result: { data: { podShopOrdering: answer } } }]);
    expect(result.current).toEqual(SHOP_ORDERING_OPEN);
    await waitFor(() => expect(result.current.open).toBe(false));
  });

  it('stays open and logs when the question fails', async () => {
    const error = vi.spyOn(logs.mWeb, 'error').mockImplementation(() => undefined);
    const { result } = run([{ request: { query: POD_SHOP_ORDERING }, error: new Error('down') }]);
    await waitFor(() => expect(error).toHaveBeenCalledWith('useShopOrdering', 'load', expect.anything()));
    expect(result.current).toEqual(SHOP_ORDERING_OPEN);
    error.mockRestore();
  });
});
