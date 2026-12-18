import type { VenuePosOrderType } from '@duncit/gql-types';

export const ORDER_TYPES: readonly VenuePosOrderType[] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];

/** The shared word for each order type. */
export const ORDER_TYPE_KEY: Readonly<Record<VenuePosOrderType, string>> = {
  DINE_IN: 'venueSmartWebPos.common.dineIn',
  TAKEAWAY: 'venueSmartWebPos.common.takeaway',
  DELIVERY: 'venueSmartWebPos.common.delivery',
};
