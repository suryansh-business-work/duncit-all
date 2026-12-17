import type { ComponentType } from 'react';

import { VenueSmartFloorScreen } from '../shared/VenueSmartEntryScreens';
import { TableDetailScreen } from './TableDetailScreen';

/**
 * Venue Smart stack screens for tables, the floor plan, table QR and staff tasks. Each screen takes no props (it reads
 * its params with useRoute) and is registered on both apps' stacks by
 * venueSmart/routes.ts.
 */
export type TablesStackParamList = {
  /** The floor as a screen (Venue Studio also has it as its Tables tab). */
  VenueSmartFloor: undefined;
  /** One table: its status, name and seats, QR and recent history. */
  VenueSmartTable: { id: string };
};

export const TABLES_SCREENS: Readonly<Record<keyof TablesStackParamList, ComponentType>> = {
  VenueSmartFloor: VenueSmartFloorScreen,
  VenueSmartTable: TableDetailScreen,
};
