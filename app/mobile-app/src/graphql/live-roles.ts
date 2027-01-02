import { gql } from '@/generated/graphql';

/**
 * Everything the signed-in member has live right now, by the part they play in
 * it. Home's bottom bar reads this; a server that does not know the query yet
 * simply leaves the bar out.
 */
export const MyLiveRolesDocument = gql(`
  query MobileMyLiveRoles {
    myLiveRoles {
      hosting {
        ...MobileLivePodFields
        guest_names
        club_admin {
          ...MobileLiveContactFields
        }
      }
      venue {
        ...MobileLivePodFields
        guest_names
        host {
          ...MobileLiveContactFields
        }
        club_admin {
          ...MobileLiveContactFields
        }
      }
      club_admin {
        ...MobileLivePodFields
        guest_names
        host {
          ...MobileLiveContactFields
        }
        venue {
          ...MobileLiveContactFields
        }
      }
      attending {
        ...MobileLivePodFields
        host {
          ...MobileLiveContactFields
        }
      }
    }
  }
  fragment MobileLiveContactFields on LiveContact {
    name
    phone
  }
  fragment MobileLivePodFields on LivePodSummary {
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
`);

/** The caller's own ticket for a live pod, with its QR picture. */
export const LiveTicketDocument = gql(`
  query MobileLiveTicket($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      membership_id
      ticket_code
      qr_token_image
      status
      venue_address
    }
  }
`);

/** Read again while the QR is on screen, without fetching the picture again. */
export const LiveTicketStatusDocument = gql(`
  query MobileLiveTicketStatus($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      status
    }
  }
`);
