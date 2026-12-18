import { gql, type TypedDocumentNode } from '@apollo/client';
import type { MutationSetVenueKitInterestStatusArgs, VenueKitInterest, VenueKitInterestSummary } from '@duncit/gql-types';

export type InterestRow = Omit<VenueKitInterest, '__typename'>;

export const VENUE_KIT_SUMMARY: TypedDocumentNode<{ venueKitInterestSummary: VenueKitInterestSummary }> = gql`
  query VenueKitInterestSummary {
    venueKitInterestSummary {
      total
      phone_verified
      by_status {
        status
        count
      }
    }
  }
`;

export const VENUE_KIT_INTERESTS_TABLE = gql`
  query VenueKitInterestsTable($query: TableQueryInput) {
    venueKitInterestsTable(query: $query) {
      total
      rows {
        id
        name
        email
        email_verified_at
        phone_extension
        phone_number
        phone_verified
        phone_verified_at
        source
        status
        note
        submission_count
        last_submitted_at
        created_at
      }
    }
  }
`;

export const SET_VENUE_KIT_INTEREST_STATUS: TypedDocumentNode<
  { setVenueKitInterestStatus: Pick<VenueKitInterest, 'id' | 'status'> },
  MutationSetVenueKitInterestStatusArgs
> = gql`
  mutation SetVenueKitInterestStatus($input: VenueKitInterestStatusInput!) {
    setVenueKitInterestStatus(input: $input) {
      id
      status
    }
  }
`;
