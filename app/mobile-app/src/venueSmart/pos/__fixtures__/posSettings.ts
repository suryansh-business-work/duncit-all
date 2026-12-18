import { VenuePosEventType, VenueSalesMethod, VenueShiftStatus } from '@/generated/graphql/graphql';

import { SHIFT } from './pos';

/** What POS settings' Today, Shifts and Activity sections read. */

export const TODAY = {
  total_paise: 150_000,
  paid_orders: 4,
  average_order_paise: 37_500,
  vs_previous_pct: 12.4,
  by_method: [
    { method: VenueSalesMethod.Upi, paise: 100_000, count: 3 },
    { method: VenueSalesMethod.Qr, paise: 50_000, count: 1 },
  ],
  open_bills: 2,
  held_bills: 1,
  refunds_waiting: 3,
};
export const CLOSED = {
  ...SHIFT,
  id: 'sh0',
  status: VenueShiftStatus.Closed,
  closed_at: '2026-12-16T18:30:00Z',
  counted_cash_paise: 150_000,
  difference_paise: 0,
};
export const EVENT = {
  id: 'e1',
  type: VenuePosEventType.DiscountApplied,
  actor: 'Counter phone',
  approved_by: 'Meera',
  order_no: '#033',
  amount_paise: 5_000,
  created_at: '2026-12-17T10:15:00Z',
};
