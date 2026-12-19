import { gql } from '@/generated/graphql';

/** How a venue's live view may travel: the venue's Wi-Fi first and then Duncit, only the Wi-Fi, or not at all. */
export const VenueSmartLiveSettingsDocument = gql(`
  query VenueSmartLiveSettings($venue_id: ID!) {
    venueLiveSettings(venue_id: $venue_id) {
      venue_id
      mode
    }
  }
`);

export const SetVenueSmartLiveModeDocument = gql(`
  mutation SetVenueSmartLiveMode($venue_id: ID!, $mode: VenueLiveMode!) {
    setVenueLiveMode(venue_id: $venue_id, mode: $mode) {
      venue_id
      mode
    }
  }
`);
