import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenueLiveMode, VenueLiveSettings } from '@duncit/gql-types';

type LiveSettings = Pick<VenueLiveSettings, 'venue_id' | 'mode'>;

/** How a venue's live view may travel: the venue's Wi-Fi first and then Duncit, only the Wi-Fi, or not at all. */
export const WEB_LIVE_SETTINGS: TypedDocumentNode<{ venueLiveSettings: LiveSettings }, { venue_id: string }> = gql`
  query VenueSmartLiveSettings($venue_id: ID!) {
    venueLiveSettings(venue_id: $venue_id) {
      venue_id
      mode
    }
  }
`;

export const WEB_SET_LIVE_MODE: TypedDocumentNode<{ setVenueLiveMode: LiveSettings }, { venue_id: string; mode: VenueLiveMode }> = gql`
  mutation SetVenueSmartLiveMode($venue_id: ID!, $mode: VenueLiveMode!) {
    setVenueLiveMode(venue_id: $venue_id, mode: $mode) {
      venue_id
      mode
    }
  }
`;
