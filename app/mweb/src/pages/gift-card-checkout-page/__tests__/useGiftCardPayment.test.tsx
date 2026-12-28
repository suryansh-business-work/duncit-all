import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useGiftCardPayment } from '../useGiftCardPayment';
import { CHECKOUT_ME, PUBLIC_FINANCE } from '../../checkout-page/queries';
import { checkoutDefaults } from '../../checkout-page/checkout';
import type { GiftCardSelection } from '../../gift-cards-page/queries';

const h = vi.hoisted(() => ({
  queries: new Map<unknown, unknown>(),
  loadRazorpay: vi.fn(),
  mutate: vi.fn(),
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (doc: unknown) => h.queries.get(doc) ?? { data: undefined, loading: false },
  useMutation: () => [h.mutate, { loading: false }],
}));
vi.mock('../../checkout-page/razorpayCheckout', () => ({
  loadRazorpay: h.loadRazorpay,
  openRazorpayCheckout: vi.fn(),
}));
vi.mock('../../checkout-page/useCheckoutBillingForm', () => ({
  useCheckoutBillingForm: () => ({ control: {}, handleSubmit: vi.fn(), getValues: vi.fn(), reset: vi.fn(), persistMainAddress: vi.fn(), mainAddress: null }),
}));

const withFinance = (finance: object | undefined) => {
  h.queries.clear();
  h.queries.set(PUBLIC_FINANCE, { data: finance ? { publicFinanceSettings: finance } : undefined, loading: false });
  h.queries.set(CHECKOUT_ME, { data: { me: null }, loading: false });
};

beforeEach(() => {
  vi.clearAllMocks();
  h.loadRazorpay.mockResolvedValue(undefined);
});

describe('useGiftCardPayment Razorpay preload', () => {
  it('fetches the Razorpay script once Razorpay is the live gateway', async () => {
    withFinance({ razorpay_enabled: true, dummy_mode: false });
    renderHook(() => useGiftCardPayment({ total: 500, onPaymentFailure: vi.fn() }));
    await waitFor(() => expect(h.loadRazorpay).toHaveBeenCalledTimes(1));
  });

  it('does not fetch it for the dummy gateway or before the settings arrive', () => {
    withFinance({ razorpay_enabled: false, dummy_mode: true });
    renderHook(() => useGiftCardPayment({ total: 500, onPaymentFailure: vi.fn() }));
    withFinance(undefined);
    renderHook(() => useGiftCardPayment({ total: 500, onPaymentFailure: vi.fn() }));
    expect(h.loadRazorpay).not.toHaveBeenCalled();
  });

  it('keeps the page working when the preload fails (Pay loads the script again)', async () => {
    h.loadRazorpay.mockRejectedValue(new Error('offline'));
    withFinance({ razorpay_enabled: true });
    const { result } = renderHook(() => useGiftCardPayment({ total: 500, onPaymentFailure: vi.fn() }));
    await waitFor(() => expect(h.loadRazorpay).toHaveBeenCalledTimes(1));
    expect(result.current).toBeTruthy();
  });
});

describe('useGiftCardPayment pay', () => {
  const selection = { design_id: 'd1', quantity: 1, delivery_mode: 'DIGITAL', amount: 500 } as GiftCardSelection;

  it('sends the amount on the Pay button, so nothing else can be charged', async () => {
    h.mutate.mockResolvedValue({ data: { dummyGiftCardCheckout: { id: 'pay1', status: 'SUCCESS' } } });
    withFinance({ razorpay_enabled: false, dummy_mode: true });
    const { result } = renderHook(() => useGiftCardPayment({ total: 560, onPaymentFailure: vi.fn() }));
    await act(() => result.current.pay(selection, checkoutDefaults, null));
    expect(h.mutate).toHaveBeenCalledWith({ variables: { input: expect.objectContaining({ amount: 500, expected_total: 560 }) } });
    expect(result.current.success).toMatchObject({ id: 'pay1' });
  });

  it('shows why when the total has changed, and charges nothing', async () => {
    h.mutate.mockRejectedValue(new Error('The total has changed since you opened this page.'));
    withFinance({ razorpay_enabled: false, dummy_mode: true });
    const { result } = renderHook(() => useGiftCardPayment({ total: 560, onPaymentFailure: vi.fn() }));
    await act(() => result.current.pay(selection, checkoutDefaults, null));
    expect(result.current.error).toContain('total has changed');
    expect(result.current.success).toBeNull();
  });
});
