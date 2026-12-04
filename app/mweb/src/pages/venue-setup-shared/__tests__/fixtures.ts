import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { UPDATE_VENUE_SETUP, UPDATE_VENUE_SETUP_SETTINGS, VENUE_SETUP, VENUE_SETUP_CONFIG, type SetupConfig, type SetupVenue } from '../queries';

export const VENUE_ID = 'v1';

export const setupVenue = (over: Partial<SetupVenue> = {}): SetupVenue => ({
  __typename: 'Venue',
  id: VENUE_ID,
  status: 'PENDING',
  venue_type: 'Cafe',
  capacity_items: [{ __typename: 'VenueCapacityItem', label: 'Main hall', capacity: 40 }],
  amenities: ['Wi-Fi'],
  facilities: [],
  security: ['CCTV', 'Bouncer on duty'],
  ...over,
} as SetupVenue);

export const setupConfig = (over: Partial<SetupConfig> = {}): SetupConfig => ({
  __typename: 'VenueRegistrationConfig',
  venue_types: ['Cafe', 'Studio'],
  capacity_item_limit: 3,
  amenities: ['Wi-Fi', 'Parking'],
  facilities: ['Projector', 'Stage'],
  security: ['CCTV'],
  own_option_limit: 2,
  own_option_max_length: 12,
  ...over,
} as SetupConfig);

export const venueMock = (venue: SetupVenue | null = setupVenue(), delay = 0): MockedResponse => ({
  request: { query: VENUE_SETUP, variables: { venue_id: VENUE_ID } },
  result: { data: { myVenue: venue } },
  delay,
});

export const venueErrorMock = (message = 'Not your venue'): MockedResponse => ({
  request: { query: VENUE_SETUP, variables: { venue_id: VENUE_ID } },
  result: { errors: [new GraphQLError(message)] },
});

export const configMock = (config: SetupConfig = setupConfig(), delay = 0): MockedResponse => ({
  request: { query: VENUE_SETUP_CONFIG },
  result: { data: { venueRegistrationConfig: config } },
  delay,
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export const configErrorMock = (message = 'Catalogue unavailable'): MockedResponse => ({
  request: { query: VENUE_SETUP_CONFIG },
  result: { errors: [new GraphQLError(message)] },
});

/** The save: each call's input is pushed to `sent`; a message makes the server refuse it. */
export const saveMock = (sent: unknown[], refusal?: string): MockedResponse => ({
  request: { query: UPDATE_VENUE_SETUP, variables: () => true },
  result: (variables: { input: unknown }) => {
    sent.push(variables.input);
    return refusal === undefined ? { data: { updateVenueSetup: setupVenue() } } : { errors: [new GraphQLError(refusal)] };
  },
});

/** The settings save (leaves, hours): each call's input is pushed to `sent`; a message makes the server refuse it. */
export const settingsMock = (sent: unknown[], refusal?: string): MockedResponse => ({
  request: { query: UPDATE_VENUE_SETUP_SETTINGS, variables: () => true },
  result: (variables: { venue_doc_id: string; input: unknown }) => {
    sent.push({ venue_doc_id: variables.venue_doc_id, ...(variables.input as object) });
    if (refusal !== undefined) return { errors: [new GraphQLError(refusal)] };
    return {
      data: {
        updateVenueSettings: {
          __typename: 'Venue',
          id: VENUE_ID,
          settings: { __typename: 'VenueSettings', operating_hours: null, weekly_off_days: [], holidays: [] },
        },
      },
    };
  },
});
