import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import CheckoutShipmentRow from '../CheckoutShipmentRow';
import type { CheckoutShipment } from '../../orders-history-page/checkout.queries';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('../../../utils/dateFormat', () => ({ useDateFormat: () => ({ formatDate: () => '3 Mar 2026' }) }));

const line = (over: object = {}) => ({ name: 'Bowl', qty: 2, brand_id: 'b1', brand_name: 'Paws', ...over });

const renderRow = (over: object = {}) =>
  render(
    <MemoryRouter>
      <CheckoutShipmentRow
        shipment={
          {
            id: 's1',
            order_no: 'PO-9',
            fulfilment_method: 'SHIP',
            fulfilment_status: 'SHIPPED',
            cancelled_at: null,
            delivered_at: null,
            shiprocket: null,
            line_items: [line()],
            ...over,
          } as unknown as CheckoutShipment
        }
      />
    </MemoryRouter>
  );

const shipment = () => screen.getByTestId('checkout-shipment-s1');
const delivered = fallbackT('mweb.ordersHistory.deliveredOn', { vars: { date: '3 Mar 2026' } });
const estimate = fallbackT('mweb.podShopOrders.courierEstimate', { vars: { date: '5 Mar' } });

describe('CheckoutShipmentRow', () => {
  it('names the seller and the items, and links to the shipment’s own page', () => {
    renderRow({ line_items: [line(), line({ name: 'Leash', qty: 1 })] });
    expect(shipment()).toHaveTextContent(fallbackT('mweb.podShopOrders.soldBy', { vars: { brand: 'Paws' } }));
    expect(shipment()).toHaveTextContent('Bowl × 2, Leash × 1');
    expect(screen.getByTestId('checkout-shipment-status-s1')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-shipment-view-s1')).toHaveAttribute('href', '/orders/s1');
    expect(screen.getByRole('link', { name: fallbackT('mweb.orderDetail.openOrder', { vars: { orderNo: 'PO-9' } }) })).toBeInTheDocument();
  });

  it('names no seller for a brand that is no longer on record', () => {
    renderRow({ line_items: [line({ brand_name: '' })] });
    expect(shipment().querySelector('strong')).toBeNull();
    expect(shipment()).toHaveTextContent('Bowl × 2');
  });

  it('gives the courier’s estimate while the shipment is on its way', () => {
    renderRow({ shiprocket: { etd: '5 Mar' } });
    expect(shipment()).toHaveTextContent(estimate);
    expect(shipment()).not.toHaveTextContent(delivered);
  });

  it('says when it arrived, and drops the estimate', () => {
    renderRow({ fulfilment_status: 'DELIVERED', delivered_at: '2026-03-03T10:00:00.000Z', shiprocket: { etd: '5 Mar' } });
    expect(shipment()).toHaveTextContent(delivered);
    expect(shipment()).not.toHaveTextContent(estimate);
  });
});
