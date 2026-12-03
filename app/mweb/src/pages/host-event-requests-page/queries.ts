import { gql, type TypedDocumentNode } from '@apollo/client';

/**
 * Host Options › Event Requests on mWeb: what members asked the signed-in host
 * to run, every status's count, and Mark fulfilled / Dismiss — the same three
 * operations the Partner app's EventRequestsPage (target HOST, scope owner) and
 * the native screen send. The server limits each to requests addressed to the
 * signed-in host.
 */

export type EventRequestStatus = 'OPEN' | 'ACCEPTED' | 'COUNTERED' | 'REJECTED' | 'FULFILLED' | 'DISMISSED';

/** What the host may close a request as by hand. */
export type HostRequestClose = 'FULFILLED' | 'DISMISSED';

export interface HostEventRequestRow {
  id: string;
  requester_name: string;
  note?: string | null;
  status: EventRequestStatus;
  closed_at?: string | null;
  created_at: string;
  response_note?: string | null;
}

export interface HostEventRequestCounts {
  open: number;
  accepted: number;
  countered: number;
  rejected: number;
  fulfilled: number;
  dismissed: number;
  total: number;
}

interface TableQuery {
  page: number;
  page_size: number;
  sort_by: string;
  sort_dir: 'asc' | 'desc';
  search?: string;
}

export const HOST_EVENT_REQUESTS: TypedDocumentNode<
  { myReceivedEventRequestsTable: { total: number; rows: HostEventRequestRow[] } },
  { query: TableQuery }
> = gql`
  query MwebHostEventRequests($query: TableQueryInput) {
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
`;

export const HOST_EVENT_REQUEST_COUNTS: TypedDocumentNode<{ myReceivedEventRequestCounts: HostEventRequestCounts }> = gql`
  query MwebHostEventRequestCounts {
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
`;

export const UPDATE_EVENT_REQUEST_STATUS: TypedDocumentNode<
  { updateEventRequestStatus: { id: string; status: EventRequestStatus; closed_at?: string | null } },
  { id: string; status: HostRequestClose }
> = gql`
  mutation MwebUpdateEventRequestStatus($id: ID!, $status: EventRequestStatus!) {
    updateEventRequestStatus(id: $id, status: $status) {
      id
      status
      closed_at
    }
  }
`;
