import type { ComponentType } from 'react';

import type { VenuePosOrderType } from '@/generated/graphql/graphql';

import { VenueSmartPosScreen } from '../shared/VenueSmartEntryScreens';
import { CloseShiftScreen } from './CloseShiftScreen';
import { PosOfflineSaleScreen } from './offline/PosOfflineSaleScreen';
import { PosBillScreen } from './PosBillScreen';
import { PosOrderScreen } from './PosOrderScreen';
import { PosPayScreen } from './PosPayScreen';
import { PosReceiptScreen } from './PosReceiptScreen';
import { PosSettingsScreen } from './PosSettingsScreen';

/**
 * Venue Smart stack screens for the counter POS: ring up a bill, the bill,
 * taking payment, the receipt (and its refunds), closing a shift, a cash sale
 * made offline and the POS settings. Each screen takes no props (it reads its params with useRoute) and
 * is registered on both apps' stacks by venueSmart/routes.ts.
 */
export type PosStackParamList = {
  /** The POS home as a screen (Venue Studio also has it as its POS tab). */
  VenueSmartPos: undefined;
  VenueSmartPosSettings: undefined;
  /** Pick items: a new bill (no orderId) or more items on an open one. */
  VenueSmartPosOrder: {
    registerId: string;
    type: VenuePosOrderType;
    tableId?: string;
    /** How many are dining in (a new bill only). */
    guests?: number;
    orderId?: string;
  };
  VenueSmartPosBill: { orderId: string };
  VenueSmartPosPay: { orderId: string };
  VenueSmartPosReceipt: { orderId: string };
  VenueSmartPosCloseShift: { shiftId: string };
  /** A cash sale rung up while the register has no internet, synced later. */
  VenueSmartPosOfflineSale: { registerId: string; type: VenuePosOrderType };
};

export const POS_SCREENS: Readonly<Record<keyof PosStackParamList, ComponentType>> = {
  VenueSmartPos: VenueSmartPosScreen,
  VenueSmartPosSettings: PosSettingsScreen,
  VenueSmartPosOrder: PosOrderScreen,
  VenueSmartPosBill: PosBillScreen,
  VenueSmartPosPay: PosPayScreen,
  VenueSmartPosReceipt: PosReceiptScreen,
  VenueSmartPosCloseShift: CloseShiftScreen,
  VenueSmartPosOfflineSale: PosOfflineSaleScreen,
};
