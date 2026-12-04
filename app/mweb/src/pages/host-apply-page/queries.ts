import { gql } from '@apollo/client';

// The apply flow itself (category → survey → submitHostRequest) and its GraphQL
// live in @duncit/earn, shared with the Partners portal. What stays here is
// Host Studio's own banner + categories card.

export type HostRequestStatus = 'REQUESTED' | 'ACKNOWLEDGED' | 'APPROVED' | 'REJECTED';

export interface MyHostRequest {
  id: string;
  request_no: string;
  status: HostRequestStatus;
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
  created_at: string;
}

export const MY_HOST_REQUEST = gql`
  query MyHostRequest {
    myHostRequest {
      id
      request_no
      status
      super_category_name
      category_name
      sub_category_name
      created_at
    }
  }
`;

export interface HostCategory {
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
}

export const MY_HOST_CATEGORIES = gql`
  query MyHostCategories {
    myHost {
      host_categories {
        super_category_name
        category_name
        sub_category_name
      }
    }
  }
`;

/** "Super › Category › Sub" — drops empty parts; separator " › " (kept in sync with native). */
export function formatCategoryPath(cat: HostCategory): string {
  return [cat.super_category_name, cat.category_name, cat.sub_category_name]
    .filter(Boolean)
    .join(' › ');
}

/** Active (in-process) requests lock the banner to a read-only "Applied". */
const ACTIVE_STATUSES = new Set<HostRequestStatus>(['REQUESTED', 'ACKNOWLEDGED']);

/**
 * Banner CTA state from the caller's latest active request.
 * null → can apply; an active (REQUESTED|ACKNOWLEDGED) request → locked "Applied";
 * terminal/anything else → can apply again.
 */
export function applyButtonState(
  myHostRequest: Pick<MyHostRequest, 'status'> | null | undefined,
): { label: string; disabled: boolean } {
  if (myHostRequest && ACTIVE_STATUSES.has(myHostRequest.status)) {
    return { label: 'Applied', disabled: true };
  }
  return { label: 'Apply Now', disabled: false };
}
