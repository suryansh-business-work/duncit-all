import type { VenueRegistrationApi } from '@duncit/forms/schemas';

import {
  SubmitVenueFinalDocument,
  SubmitVenueStep1Document,
  SubmitVenueStep2Document,
  SubmitVenueStep3Document,
  UpdateApprovedVenueDocument,
} from '@/graphql/venue-registration';
import type {
  UpdateApprovedVenueInput,
  VenueStep2Input,
  VenueStep3Input,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';

const AUTH = { auth: true } as const;

/**
 * The server's five writes, as the phone sends them; their order is the shared `flow`'s.
 * The shared rules carry a pick (payout method, diet, spice level) as the text the
 * server listed; the schema has checked it against that list before it is sent, so
 * the two inputs below only take the server's enum names back.
 */
export const registrationApi: VenueRegistrationApi = {
  saveDetails: async (input, venue_id) =>
    (await graphqlRequest(SubmitVenueStep1Document, { input, venue_id }, AUTH)).submitVenueStep1.id,
  saveDocuments: (input, venue_id) =>
    graphqlRequest(SubmitVenueStep2Document, { input: input as VenueStep2Input, venue_id }, AUTH),
  saveOwner: (input, venue_id) =>
    graphqlRequest(SubmitVenueStep3Document, { input: input as VenueStep3Input, venue_id }, AUTH),
  submit: async (venue_id) =>
    (await graphqlRequest(SubmitVenueFinalDocument, { venue_id }, AUTH)).submitVenueFinal.id,
  updateApproved: (input, venue_id) =>
    graphqlRequest(
      UpdateApprovedVenueDocument,
      { input: input as UpdateApprovedVenueInput, venue_id },
      AUTH,
    ),
};
