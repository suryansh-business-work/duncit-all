import type { VenuePosOrderType } from '@duncit/gql-types';

/** The next bill, before its first dish makes it: how it is served and, when dining in, who sits where. */
export interface NewBill {
  type: VenuePosOrderType;
  guests: number;
  /** '' for no table. */
  tableId: string;
}

export const BLANK_BILL: NewBill = { type: 'DINE_IN', guests: 1, tableId: '' };

export const ORDER_TYPES: readonly VenuePosOrderType[] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];

/** The shared word for each order type. */
export const ORDER_TYPE_KEY: Readonly<Record<VenuePosOrderType, string>> = {
  DINE_IN: 'venueSmartWebPos.common.dineIn',
  TAKEAWAY: 'venueSmartWebPos.common.takeaway',
  DELIVERY: 'venueSmartWebPos.common.delivery',
};
