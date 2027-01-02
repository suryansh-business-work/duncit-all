import { gql } from '@apollo/client';

/** Everything live for the signed-in member. Native twin: graphql/live-roles. */
export const MY_LIVE_ROLES = gql`
  fragment LiveContactFields on LiveContact {
    name
    phone
  }
  fragment LivePodFields on LivePodSummary {
    pod_id
    title
    image_url
    venue_name
    space_name
    starts_at
    ends_at
    guest_count
    attended_count
  }
  query MyLiveRoles {
    myLiveRoles {
      hosting {
        ...LivePodFields
        guest_names
        club_admin {
          ...LiveContactFields
        }
      }
      venue {
        ...LivePodFields
        guest_names
        host {
          ...LiveContactFields
        }
        club_admin {
          ...LiveContactFields
        }
      }
      club_admin {
        ...LivePodFields
        guest_names
        host {
          ...LiveContactFields
        }
        venue {
          ...LiveContactFields
        }
      }
      attending {
        ...LivePodFields
        host {
          ...LiveContactFields
        }
      }
    }
  }
`;

/** The caller's own ticket for a live pod, with its QR picture. */
export const LIVE_TICKET = gql`
  query LiveTicket($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      membership_id
      ticket_code
      status
      venue_address
      qr_token_image
    }
  }
`;

/** Read again while the QR is on screen, without redrawing the picture. */
export const LIVE_TICKET_STATUS = gql`
  query LiveTicketStatus($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      status
    }
  }
`;
