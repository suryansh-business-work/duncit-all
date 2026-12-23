import { gql, type TypedDocumentNode } from '@apollo/client';
import type { MutationSetVenuePlanRequestStatusArgs, VenuePlanRequest, VenuePlanRequestSummary } from '@duncit/gql-types';

/** One row of the Plan requests table: only what the table and the status dialog show. */
export type PlanRequestRow = Pick<
  VenuePlanRequest,
  'id' | 'plan' | 'name' | 'email' | 'phone_extension' | 'phone_number' | 'description' | 'status' | 'note' | 'created_at'
>;

export const VENUE_PLAN_REQUEST_SUMMARY: TypedDocumentNode<{ venuePlanRequestSummary: VenuePlanRequestSummary }> = gql`
  query VenuePlanRequestSummary {
    venuePlanRequestSummary {
      total
      by_status {
        status
        count
      }
    }
  }
`;

export const VENUE_PLAN_REQUESTS_TABLE = gql`
  query VenuePlanRequestsTable($query: TableQueryInput) {
    venuePlanRequestsTable(query: $query) {
      total
      rows {
        id
        plan
        name
        email
        phone_extension
        phone_number
        description
        status
        note
        created_at
      }
    }
  }
`;

export const SET_VENUE_PLAN_REQUEST_STATUS: TypedDocumentNode<
  { setVenuePlanRequestStatus: Pick<VenuePlanRequest, 'id' | 'status' | 'note'> },
  MutationSetVenuePlanRequestStatusArgs
> = gql`
  mutation SetVenuePlanRequestStatus($input: VenuePlanRequestStatusInput!) {
    setVenuePlanRequestStatus(input: $input) {
      id
      status
      note
    }
  }
`;
