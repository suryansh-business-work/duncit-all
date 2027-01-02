import { renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { usePodGstPct, useProductCheckoutGst } from '@/hooks/useCheckoutGst';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as jest.Mock;
const ITEMS = [{ pod_id: 'p1', product_id: 'a', quantity: 2 }];
const GST = { gst_pct: 9.5, gst_amount: 24.3 };

const deferred = () => {
  let resolve: (value: unknown) => void = () => undefined;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('usePodGstPct', () => {
  it('asks for the pod and amount and answers the server rate', async () => {
    request.mockResolvedValue({ checkoutQuote: { gst_pct: 5 } });
    const { result } = renderHook(() => usePodGstPct('p1', 500));
    await waitFor(() => expect(result.current).toBe(5));
    expect(request).toHaveBeenCalledWith(
      expect.anything(),
      { input: { pod_id: 'p1', amount: 500 } },
      { auth: true },
    );
  });

  it('does not ask without a pod or on a free one', () => {
    renderHook(() => usePodGstPct(undefined, 500));
    renderHook(() => usePodGstPct('p1', 0));
    expect(request).not.toHaveBeenCalled();
  });

  it('never shows one pod the rate answered for another', async () => {
    request.mockResolvedValueOnce({ checkoutQuote: { gst_pct: 5 } });
    const { result, rerender } = renderHook((id: string) => usePodGstPct(id, 500), {
      initialProps: 'p1',
    });
    await waitFor(() => expect(result.current).toBe(5));
    request.mockReturnValue(deferred().promise);
    rerender('p2');
    expect(result.current).toBeUndefined();
  });

  it('drops an answer that arrives after the screen has gone', async () => {
    const late = deferred();
    request.mockReturnValue(late.promise);
    const { result, unmount } = renderHook(() => usePodGstPct('p1', 500));
    unmount();
    late.resolve({ checkoutQuote: { gst_pct: 5 } });
    await late.promise;
    expect(result.current).toBeUndefined();
  });

  it('keeps the general rate and logs when the quote fails', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('offline');
    request.mockRejectedValue(error);
    const { result } = renderHook(() => usePodGstPct('p1', 500));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('checkout', 'usePodGstPct', { error }));
    expect(result.current).toBeUndefined();
    warn.mockRestore();
  });
});

describe('useProductCheckoutGst', () => {
  it("answers the server's GST for the cart, delivery charge and coupon", async () => {
    request.mockResolvedValue({ productCheckoutGst: GST });
    const { result } = renderHook(() => useProductCheckoutGst(ITEMS, 80, 'SAVE10'));
    await waitFor(() => expect(result.current).toEqual(GST));
    expect(request).toHaveBeenCalledWith(
      expect.anything(),
      { input: { items: ITEMS, delivery_charge: 80, coupon_code: 'SAVE10' } },
      { auth: true },
    );
  });

  it('answers null while no shop or delivery rate is switched on', async () => {
    request.mockResolvedValue({ productCheckoutGst: null });
    const { result } = renderHook(() => useProductCheckoutGst(ITEMS, 0, null));
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });

  it('does not ask before the delivery charge is known, or for an empty cart', () => {
    renderHook(() => useProductCheckoutGst(ITEMS, null, null));
    renderHook(() => useProductCheckoutGst([], 80, null));
    expect(request).not.toHaveBeenCalled();
  });

  it('never shows an answer given for an earlier delivery charge', async () => {
    request.mockResolvedValueOnce({ productCheckoutGst: GST });
    const { result, rerender } = renderHook(
      (charge: number) => useProductCheckoutGst(ITEMS, charge, null),
      { initialProps: 80 },
    );
    await waitFor(() => expect(result.current).toEqual(GST));
    request.mockReturnValue(deferred().promise);
    rerender(120);
    expect(result.current).toBeNull();
  });

  it('drops an answer that arrives after the screen has gone', async () => {
    const late = deferred();
    request.mockReturnValue(late.promise);
    const { result, unmount } = renderHook(() => useProductCheckoutGst(ITEMS, 80, null));
    unmount();
    late.resolve({ productCheckoutGst: GST });
    await late.promise;
    expect(result.current).toBeNull();
  });

  it('keeps the screen figure and logs when the quote fails', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    const error = new Error('offline');
    request.mockRejectedValue(error);
    const { result } = renderHook(() => useProductCheckoutGst(ITEMS, 80, null));
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('product-checkout', 'useProductCheckoutGst', { error }),
    );
    expect(result.current).toBeNull();
    warn.mockRestore();
  });
});
