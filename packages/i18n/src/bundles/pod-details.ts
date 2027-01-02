import type { NestedCatalogue } from '../catalogue';

/**
 * Copy for the shared pod details panel.
 *
 * Its own namespace rather than a host surface's, because the package renders
 * inside more than one build and a second copy of these sentences is exactly
 * the drift rule 40 exists to stop.
 */
export const POD_DETAILS_BUNDLE: NestedCatalogue = {
  podDetailsPanel: {
    common: {
      cancelled: 'Cancelled',
      completed: 'Completed',
      created: 'Created',
      // The club card and the club-admin card answer the same missing club, so
      // the sentence is shared rather than written twice.
      noClubLinked: 'No club linked to this pod.',
      status: 'Status',
      description: 'Description',
    },
    podAttendeesSection: {
      attendees: 'Attendees',
      nobodyJoined: 'Nobody has joined this pod yet.',
      // One booking can admit several people, so the row reports seats rather
      // than counting heads.
      seats: 'Seats',
      // What to call this person's booking. One literal key per state, because
      // `scripts/verify-translation-keys.mjs` greps source for the literal
      // string — a key composed at runtime reads as shipped-but-never-rendered.
      statusHost: 'Host',
      statusAttendee: 'Attendee',
      statusJoined: 'Joined',
      // "Visited" once the pod has happened AND they were checked in at the
      // door — the word the member is quoting when they complain.
      statusVisited: 'Visited',
      statusBackoutInProcess: 'Backout in process',
      statusBackedOut: 'Backed out',
      spotFilledBy: 'Spot filled by {name}',
    },
    podClubAdminsCard: {
      clubAdminDetails: 'Club Admin Details',
      email: 'Email',
      noClubAdmins: 'This club has no club admins.',
      phone: 'Phone',
      whatsapp: 'WhatsApp',
    },
    podClubCard: {
      club: 'Club',
      viewClub: 'View club',
    },
    podDetailsHeader: {
      editPod: 'Edit pod',
    },
    podFeedbackSection: {
      ratings: 'Ratings',
      noRatings: 'No one has rated this pod yet.',
      ratingsCount: '{count} ratings',
    },
    podFinanceSection: {
      breakdownUnavailable: 'Finance breakdown is not available for this pod.',
      noSettlement: 'No settlement recorded for this pod yet.',
      bookings: 'Bookings',
      collectedTotal: 'Collected total',
      // Shown only when money actually went back. A cancelled pod refunds every
      // booking, which is why its collected total reads zero.
      refunded: 'Refunded to buyers',
      refundedBookings: 'Bookings refunded',
      finance: 'Finance',
      frozenSnapshot: 'Frozen snapshot',
      live: 'Live',
      pendingApproval: 'Pending approval',
      settled: 'Settled',
      payoutNote: 'Payouts are released after Finance approval.',
      // A FREE pod moves no platform money — the card shows this, not figures.
      freePod: 'Free pod',
      freeNote:
        'Nobody pays to join a free pod, so there is no payout. The host settles any venue charges directly with the venue.',
    },
    podHostsCard: {
      hosts: 'Hosts',
      primary: 'Primary',
      noHosts: 'No hosts on this pod.',
      noContact: 'No contact on file',
    },
    hostVenue: {
      title: 'External venue',
      warning:
        'This is not a Duncit approved venue. The host chose it and manages it: venue arrangements and any venue cancellation are the host’s. Duncit does not own or manage the venue.',
      name: 'Venue name',
      address: 'Address',
      landmark: 'Landmark',
      review: 'Duncit review',
      pending: 'Waiting for review',
      approved: 'Approved',
      rejected: 'Rejected',
      commission: 'Duncit commission',
      openInMaps: 'Open in Maps',
      photoAlt: 'Host photo {n} of the venue',
    },
    podOverviewCard: {
      ends: 'Ends',
      likesComments: 'Likes · Comments',
      meeting: 'Meeting',
      overview: 'Overview',
      peopleIn: 'People in',
      podId: 'Pod ID',
      products: 'Products',
      // Whether this pod sells the club's products alongside its tickets.
      productsEnabled: 'Enabled',
      productsOff: 'Off',
      spotsLeft: 'Spots left',
      views: 'Views',
      when: 'When',
      zone: 'Zone',
    },
    /** Who opened a pod: the Views row and the pods table's Hits open it. */
    podViewers: {
      title: 'Who viewed {title}',
      titleNoPod: 'Who viewed this pod',
      seeWho: 'See who',
      openList: 'See who viewed this pod',
      totalViews: '{count} views',
      signedIn: '{count} signed-in people',
      anonymousViews: '{count} anonymous views',
      untracked: '{count} earlier views with no record of who',
      anonymous: 'Anonymous (not signed in)',
      deletedAccount: 'Deleted account',
      viewedTimes: 'Viewed {count}×',
      lastViewed: 'Last viewed {when}',
      empty: 'Nobody has opened this pod since viewers started being recorded.',
      loadFailed: 'Could not load who viewed this pod.',
      retry: 'Try again',
      close: 'Close',
    },
    podPaymentsSection: {
      amount: 'Amount',
      coupon: 'Coupon',
      gateway: 'Gateway',
      noPaymentsRecordedForThisPod: 'No payments recorded for this pod.',
      paidAt: 'Paid at',
      payer: 'Payer',
      paymentId: 'Payment ID',
      paymentsAndTransactions: 'Payments & transactions',
    },
    podStatusChips: {
      cancelled: 'Cancelled',
      completed: 'Completed',
    },
    podTimelineSection: {
      podDate: 'Pod date',
      timeline: 'Timeline',
      // The trail under the lifecycle strip: every edit, approval and
      // cancellation recorded against this pod.
      activity: 'Activity',
      // A lifecycle step the pod has not reached, so there is no date to stamp.
      pending: 'Pending',
    },
  },
};
