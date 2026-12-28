import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';

import OrderActionsCard from '../../src/pages/orders/order-detail/OrderActionsCard';
import type { OrderActions } from '../../src/pages/orders/order-detail/useOrderActions';
import type { StoreAdminOrder } from '../../src/pages/orders/queries';
import { renderConsole } from './harness';

/** Only calling an order off refunds the shopper, so the button has to be there whenever the server allows it. */

const actions = { busy: false, noteBusy: false, cancelBusy: false, setStatus: vi.fn(), addNote: vi.fn(), cancel: vi.fn(), markCodCollected: vi.fn() } as OrderActions;

const draw = (fulfilment_status: string, cancelled_at: string | null = null) => {
  const order = { id: 'o1', order_no: 'PET-1', fulfilment_status, cancelled_at, cancel_reason: 'Changed my mind', cancelled_by: 'CUSTOMER', payment_method: 'PREPAID', cod_collected_at: null };
  renderConsole(<OrderActionsCard detail={{ order, is_guest: false } as unknown as StoreAdminOrder} actions={actions} />, {});
  return screen.queryByRole('button', { name: 'ecommPortal.orders.cancelOrder' });
};

describe('the cancel button of a store order', () => {
  it.each(['PENDING', 'AWAITING_SHIPMENT', 'AWB_ASSIGNED', 'PICKUP_SCHEDULED'])('is there before the courier has it (%s)', (status) => {
    expect(draw(status)).toBeTruthy();
  });

  it('is there when only the courier cancelled, because the shopper has not been refunded', () => {
    expect(draw('CANCELLED')).toBeTruthy();
  });

  it.each(['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RTO_DELIVERED'])('is not there once it is with the courier or settled (%s)', (status) => {
    expect(draw(status)).toBeNull();
  });

  it('is not there once the order was called off, and says why', () => {
    expect(draw('CANCELLED', '2026-12-20T10:00:00.000Z')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('ecommPortal.orders.cancelledBecause');
  });
});
