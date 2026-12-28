import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenueSpaceLimits, VenueSpaceSource } from '@duncit/forms/schemas';

/** One venue as Type & Capacity edits it. */
export interface VenueSpacesVenue {
  id: string;
  status: string;
  venue_type: string | null;
  capacity_items: VenueSpaceSource[];
}

/** The server's own lists and limits, so none are typed into an app. */
export interface VenueSpacesConfig extends VenueSpaceLimits {
  venue_types: string[];
}

/** What Type & Capacity sends — only the part that changed. */
export interface VenueSpacesInput {
  venue_type?: string;
  capacity_items?: VenueSpaceSource[];
}

const SPACE_FIELDS = `
  label
  capacity
  kind
  kind_other
  photo_url
  ai_enabled
  table_id
`;

export const VENUE_SPACES: TypedDocumentNode<{ myVenue: VenueSpacesVenue | null }, { venue_id: string }> = gql`
  query VenueSpaces($venue_id: ID) {
    myVenue(venue_id: $venue_id) {
      id
      status
      venue_type
      capacity_items { ${SPACE_FIELDS} }
    }
  }
`;

export const VENUE_SPACES_CONFIG: TypedDocumentNode<{ venueRegistrationConfig: VenueSpacesConfig }> = gql`
  query VenueSpacesConfig {
    venueRegistrationConfig {
      venue_types
      capacity_item_limit
      space_kinds
      space_kind_other_max_length
      space_label_max_length
      space_capacity_max
      table_label_max_length
      table_seats_max
    }
  }
`;

export const UPDATE_VENUE_SPACES: TypedDocumentNode<
  { updateVenueSetup: VenueSpacesVenue },
  { venue_id: string; input: VenueSpacesInput }
> = gql`
  mutation UpdateVenueSpaces($venue_id: ID!, $input: VenueSetupInput!) {
    updateVenueSetup(venue_id: $venue_id, input: $input) {
      id
      status
      venue_type
      capacity_items { ${SPACE_FIELDS} }
    }
  }
`;
