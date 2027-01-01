import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { CHECKOUT_ERROR_SCOPES, useCheckoutBillingForm } from '../useCheckoutBillingForm';

const reveal = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useMutation: () => [vi.fn(), { loading: false }],
}));
vi.mock('../../../utils/showFirstError', () => ({ showFirstErrorSoon: reveal }));

beforeEach(() => {
  reveal.mockClear();
});
afterEach(() => {
  vi.clearAllMocks();
});

describe('useCheckoutBillingForm handleSubmit', () => {
  it('sends a refused Pay to the first missing field, never to the payment', async () => {
    const pay = vi.fn();
    const { result } = renderHook(() => useCheckoutBillingForm(null));
    await act(async () => {
      await result.current.handleSubmit(pay)();
    });
    expect(pay).not.toHaveBeenCalled();
    expect(reveal).toHaveBeenCalledWith(CHECKOUT_ERROR_SCOPES);
  });

  it('pays without moving the page when nothing is missing', async () => {
    const pay = vi.fn();
    const me = {
      first_name: 'Riya',
      last_name: 'Sharma',
      email: 'riya@duncit.com',
      address: {
        line1: '12 Main Street',
        line2: '',
        landmark: '',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
        country: 'India',
      },
    };
    const { result } = renderHook(() => useCheckoutBillingForm(me));
    await act(async () => {
      await result.current.handleSubmit(pay)();
    });
    expect(pay).toHaveBeenCalledTimes(1);
    expect(reveal).not.toHaveBeenCalled();
  });
});
