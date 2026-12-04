import { gql, type TypedDocumentNode } from '@apollo/client';
import type { SwitchableVenue } from '@duncit/utils';

/** One `myVenues` row as a Venue Options setup page reads it: the switcher's fields and the settings it edits. */
export interface SetupListVenue extends SwitchableVenue {
  id: string;
  settings?: {
    operating_hours?: { open: string; close: string } | null;
    weekly_off_days?: number[] | null;
    holidays?: string[] | null;
  } | null;
}

/** The owner's venues, at any status, with their hours, weekly off days and leave dates. */
export const MY_VENUES_SETUP: TypedDocumentNode<{ myVenues: SetupListVenue[] }> = gql`
  query MyVenuesSetup {
    myVenues {
      id
      venue_name
      city
      status
      settings {
        operating_hours {
          open
          close
        }
        weekly_off_days
        holidays
      }
    }
  }
`;

/** One venue as Type & Capacity and Amenities & Security edit it. */
export interface SetupVenue {
  id: string;
  status: string;
  venue_type?: string | null;
  capacity_items?: { label: string; capacity: number }[] | null;
  amenities: string[];
  facilities: string[];
  security: string[];
}

/** The catalogue those pages pick from — the server's lists and limits, never typed into the app. */
export interface SetupConfig {
  venue_types: string[];
  capacity_item_limit: number;
  amenities: string[];
  facilities: string[];
  security: string[];
  own_option_limit?: number | null;
  own_option_max_length?: number | null;
}

/** The same `myVenue` the Partner app and the native app read, at any venue status. */
export const VENUE_SETUP: TypedDocumentNode<{ myVenue: SetupVenue | null }, { venue_id: string }> = gql`
  query VenueSetup($venue_id: ID) {
    myVenue(venue_id: $venue_id) {
      id
      status
      venue_type
      capacity_items {
        label
        capacity
      }
      amenities
      facilities
      security
    }
  }
`;

export const VENUE_SETUP_CONFIG: TypedDocumentNode<{ venueRegistrationConfig: SetupConfig }> = gql`
  query VenueSetupConfig {
    venueRegistrationConfig {
      venue_types
      capacity_item_limit
      amenities
      facilities
      security
      own_option_limit
      own_option_max_length
    }
  }
`;

/** What one setup page sends — only its own fields change. */
export interface VenueSetupInput {
  venue_type?: string;
  capacity_items?: { label: string; capacity: number }[];
  amenities?: string[];
  facilities?: string[];
  security?: string[];
}

export const UPDATE_VENUE_SETUP: TypedDocumentNode<
  { updateVenueSetup: SetupVenue },
  { venue_id: string; input: VenueSetupInput }
> = gql`
  mutation UpdateVenueSetup($venue_id: ID!, $input: VenueSetupInput!) {
    updateVenueSetup(venue_id: $venue_id, input: $input) {
      id
      status
      venue_type
      capacity_items {
        label
        capacity
      }
      amenities
      facilities
      security
    }
  }
`;

/** What the leaves and hours cards send to `updateVenueSettings` — only their own fields change. */
export interface VenueSettingsInput {
  holidays?: string[];
  operating_hours?: { open: string; close: string };
  weekly_off_days?: number[];
}

/** The same `updateVenueSettings` the Partner app sends, answering with only what these pages show. */
export const UPDATE_VENUE_SETUP_SETTINGS: TypedDocumentNode<
  { updateVenueSettings: Pick<SetupListVenue, 'id' | 'settings'> },
  { venue_doc_id: string; input: VenueSettingsInput }
> = gql`
  mutation UpdateVenueSetupSettings($venue_doc_id: ID!, $input: VenueSettingsInput!) {
    updateVenueSettings(venue_doc_id: $venue_doc_id, input: $input) {
      id
      settings {
        operating_hours {
          open
          close
        }
        weekly_off_days
        holidays
      }
    }
  }
`;
