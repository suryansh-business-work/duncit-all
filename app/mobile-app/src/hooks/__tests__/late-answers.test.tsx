import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { PodsForProductDocument, PublicInventoryProductDocument } from '@/graphql/details';
import { useHostVenueOptions } from '@/hooks/useHostVenueOptions';
import { useProductDetail } from '@/hooks/useProductDetail';
import { useProductPod } from '@/hooks/useProductPod';
import { useSavedHostVenues } from '@/hooks/useSavedHostVenues';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
let mockRefresh: () => void = () => undefined;
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (load: () => void) => {
    mockRefresh = load;
  },
}));

const mockRequest = graphqlRequest as jest.Mock;

/** Holds every request open until the test answers it. */
function holdRequests() {
  const held: { resolve: (value: unknown) => void; reject: (error: Error) => void }[] = [];
  mockRequest.mockImplementation(
    () => new Promise((resolve, reject) => held.push({ resolve, reject })),
  );
  return held;
}

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('an answer that arrives after its screen has closed', () => {
  it('leaves the venue options unread', async () => {
    const held = holdRequests();
    const { result, unmount } = renderHook(() => useHostVenueOptions(true));
    unmount();
    await act(async () => held[0]!.resolve({ hostVenueOptions: { max_images: 5 } }));
    expect(result.current).toBeNull();
  });

  it('leaves the saved venues unread', async () => {
    const held = holdRequests();
    const { result, unmount } = renderHook(() => useSavedHostVenues());
    unmount();
    await act(async () => held[0]!.resolve({ myHostVenues: [{ name: 'Lake House' }] }));
    expect(result.current.venues).toBeNull();
  });

  it('only logs a saved-venues failure', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const held = holdRequests();
    const { result, unmount } = renderHook(() => useSavedHostVenues());
    unmount();
    await act(async () => held[0]!.reject(new Error('down')));
    expect(warn).toHaveBeenCalledWith('useSavedHostVenues', 'read', { error: expect.any(Error) });
    expect(result.current.failed).toBe(false);
  });

  it('only logs a product failure', async () => {
    const log = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const held = holdRequests();
    const { result, unmount } = renderHook(() => useProductDetail('p1', 'Test'));
    unmount();
    await act(async () => held[0]!.reject(new Error('down')));
    expect(log).toHaveBeenCalledWith('Test', 'loadProduct', {
      error: expect.any(Error),
      productId: 'p1',
    });
    expect(result.current.error).toBe(false);
  });

  it('only logs a pod lookup failure', async () => {
    const log = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const held = holdRequests();
    const { result, unmount } = renderHook(() => useProductPod('p1'));
    expect(mockRequest.mock.calls[0]![0]).toBe(PodsForProductDocument);
    unmount();
    await act(async () => held[0]!.reject(new Error('down')));
    expect(log).toHaveBeenCalledWith('ProductDetailScreen', 'loadPods', {
      error: expect.any(Error),
      productId: 'p1',
    });
    expect(result.current.lookup).toBe('loading');
  });
});

describe('useProductDetail on pull-to-refresh', () => {
  it('reads the product again and shows what it says now', async () => {
    let name = 'Yoga Mat';
    mockRequest.mockImplementation(async (document: unknown) =>
      document === PublicInventoryProductDocument
        ? { publicInventoryProduct: { id: 'p1', product_name: name, variants: [], images: [] } }
        : {},
    );
    const { result } = renderHook(() => useProductDetail('p1', 'Test'));
    await waitFor(() => expect(result.current.product?.product_name).toBe('Yoga Mat'));

    name = 'Cork Mat';
    act(() => mockRefresh());
    await waitFor(() => expect(result.current.product?.product_name).toBe('Cork Mat'));
  });
});
