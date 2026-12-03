import { gql } from '@/generated/graphql';

/**
 * Host Options › Event Requests, for a host on their phone: what members asked
 * the signed-in host to run, every status's count, and the host's Mark
 * fulfilled / Dismiss — the same three operations the Partner app's
 * EventRequestsPage (targetType HOST, scope owner) sends. The server limits
 * every one to requests addressed to the signed-in host.
 */
export const HostEventRequestsDocument = gql(`
  query MobileHostEventRequests($query: TableQueryInput) {
    myReceivedEventRequestsTable(target_type: HOST, query: $query) {
      total
      rows {
        id
        requester_name
        note
        status
        closed_at
        created_at
        response_note
      }
    }
  }
`);

export const HostEventRequestCountsDocument = gql(`
  query MobileHostEventRequestCounts {
    myReceivedEventRequestCounts(target_type: HOST) {
      open
      accepted
      countered
      rejected
      fulfilled
      dismissed
      total
    }
  }
`);

export const UpdateEventRequestStatusDocument = gql(`
  mutation MobileUpdateEventRequestStatus($id: ID!, $status: EventRequestStatus!) {
    updateEventRequestStatus(id: $id, status: $status) {
      id
      status
      closed_at
    }
  }
`);
