import { gql } from '@/generated/graphql';

/**
 * What waits on the venue on Workshop & Event Requests — the Studio row's red
 * count. The same two counts mWeb and the Partner app read.
 */
export const VenueRequestsWaitingDocument = gql(`
  query MobileVenueRequestsWaiting {
    venueSlotRequestCount
    myReceivedEventRequestCounts(target_type: VENUE) {
      open
    }
  }
`);
