import { inVenueSmartOrder, VENUE_TABLE_STATUS_ORDER } from '@duncit/utils';

import {
  VenueTableStatus,
  type VenueSmartStaffTaskFragment,
  type VenueSmartTableCardFragment,
} from '@/generated/graphql/graphql';
import { errorCode } from '@/utils/errors';

/** One table card on the floor plan. */
export type FloorTable = VenueSmartTableCardFragment;
/** One open or taken staff task. */
export type StaffTask = VenueSmartStaffTaskFragment;

/** Every seating status as this app's own values, in the shared order the switcher shows them. */
export const TABLE_STATUS_ORDER: readonly VenueTableStatus[] = inVenueSmartOrder(
  Object.values(VenueTableStatus),
  VENUE_TABLE_STATUS_ORDER,
);

/** Each status's theme colour; the word beside it says the same, so colour is never the only cue. */
export const STATUS_TONE: Readonly<Record<VenueTableStatus, string>> = {
  [VenueTableStatus.Available]: '$success',
  [VenueTableStatus.InUse]: '$primary',
  [VenueTableStatus.Cleaning]: '$warning',
  [VenueTableStatus.Reserved]: '$info',
};

/** The server refused because Duncit switched the feature off for the venue. */
export const isFeatureOff = (error: unknown) => errorCode(error) === 'FEATURE_DISABLED';
