export const podTypeDefs = /* GraphQL */ `
  "FREE is virtual-only — physical pods must be PAID."
  enum PodType {
    FREE
    PAID
  }

  enum PodOccurrence {
    ONE_TIME
    DAILY
    WEEKLY
    BIWEEKLY
    MONTHLY
    ALTERNATE_DAY
    WEEKENDS_ONLY
  }

  enum PodMode {
    PHYSICAL
    VIRTUAL
  }

  """
  Where a pod sits in its life, DERIVED rather than stored: cancelled is
  soft-deleted, completed is finance-settled or past its end, ongoing has
  started and not ended, and everything else is upcoming. Named PodLifecycle
  because VenuePodBucket already means the same four values scoped to one
  venue — one name for two types would be folded into one by the schema
  builder.
  """
  enum PodLifecycle {
    UPCOMING
    ONGOING
    COMPLETED
    CANCELLED
  }

  "Venue's decision on the pod's slot request — PENDING pods are offline until APPROVED."
  enum PodVenueApproval {
    NONE
    PENDING
    APPROVED
    DECLINED
  }

  "Which rule sets a pod's minimum people (Pod.min_people)."
  enum PodMinPeopleSource {
    "The club's sub-category minimum (min_pax)."
    ACTIVITY
    "The venue's minimum guests (its own setting, else the platform default)."
    VENUE
    "The pod's own minimum paid guests, plus the host's seat."
    POD
  }

  type PodMedia {
    url: String!
    type: CategoryMediaType!
  }

  input PodMediaInput {
    url: String!
    type: CategoryMediaType
  }

  """
  In what capacity someone is looking at a pod's media: its host (admins read
  as hosts), someone whose attendance was marked, or neither.
  """
  enum PodMediaViewer {
    HOST
    GUEST
    NONE
  }

  "One photo or video FROM the pod, with who put it there."
  type PodPartyMedia {
    url: String!
    type: CategoryMediaType!
    "HOST when a host uploaded it, GUEST when one of the people who came did."
    source: PodMediaViewer!
    uploaded_by_id: ID!
    uploaded_by_name: String!
    uploaded_at: String
    "This viewer uploaded it."
    mine: Boolean!
    "This viewer may take it down — their own, or anything at all if a host."
    can_remove: Boolean!
  }

  """
  A pod's media, in one read: what is on it and what this viewer may do.
  A viewer of NONE gets an EMPTY list — the link is pasted into group chats,
  so the page explains itself instead of leaking the photos to whoever it
  reached.
  """
  type PodMediaBoard {
    pod_id: ID!
    pod_title: String!
    pod_date_time: String
    viewer: PodMediaViewer!
    can_upload: Boolean!
    is_cancelled: Boolean!
    items: [PodPartyMedia!]!
    count: Int!
  }

  type PodPlaceCharge {
    label: String!
    amount: Int!
    note: String
    "True: everyone pays it. False: paid only if used. Null: the host has not said."
    is_mandatory: Boolean
  }

  input PodPlaceChargeInput {
    label: String!
    amount: Int!
    note: String
    "True when everyone must pay it, false when it is paid only if used."
    is_mandatory: Boolean
  }

  type PodProductRequest {
    product_id: ID!
    product_name: String!
    image_url: String!
    images: [String!]!
    unit_cost: Float!
    quantity: Int!
    available_count: Int!
    total_cost: Float!
    "Live product threshold: line subtotal at/above which its delivery is free (null = no offer)."
    free_delivery_above: Float
  }

  input PodProductRequestInput {
    product_id: ID!
    quantity: Int!
  }

  "Retired multi-ticket discount tier. Kept only so older app versions can still read Pod.ticket_discount_tiers, which is always empty."
  type PodTicketDiscountTier {
    min_tickets: Int!
    discount_pct: Int!
  }

  "Retired multi-ticket discount tier. Older app versions may still send it; the server ignores it."
  input PodTicketDiscountTierInput {
    min_tickets: Int!
    discount_pct: Int!
  }

  enum CoHostStatus {
    PENDING
    ACCEPTED
    DECLINED
  }

  "A co-host on a pod. View-only: they cannot edit, complete or delete it, and the pod's earnings are unaffected."
  type PodCoHost {
    user_id: ID!
    name: String!
    profile_photo: String
    status: CoHostStatus!
    invited_at: String!
    responded_at: String
  }

  "A host who can be invited as a co-host. Carries ONLY what the picker needs — never onboarding PII."
  type CoHostCandidate {
    user_id: ID!
    name: String!
    profile_photo: String
  }

  """
  How many of a pod's booked seats were actually scanned in at the door.

  Seats, not people: one booking can admit several, and a completed pod settles
  per seat. The recorded flag tells "nobody turned up" apart from "nobody
  scanned" — a virtual pod, or a host who never opened the scanner, is not a
  pod where everyone was absent.
  """
  type PodAttendanceSummary {
    attended_seats: Int!
    booked_seats: Int!
    "False when no ticket on this pod has ever been scanned."
    recorded: Boolean!
  }

  type Pod {
    id: ID!
    pod_id: String!
    pod_title: String!
    pod_hosts_id: [ID!]!
    location_id: ID
    venue_id: ID
    venue_slot_id: ID
    club_id: ID!
    club_slug: String!
    club: Club
    zone_name: String
    pod_mode: PodMode!
    meeting_platform: String
    meeting_url: String
    meeting_notes: String
    place_label: String
    place_detail: String
    "The pod's area for its card chip: the venue's locality, else its zone; null for virtual pods."
    locality: String
    pod_hashtag: [String!]!
    pod_images_and_videos: [PodMedia!]!
    "Explore reel video URL. Set = reel enabled; live pods with a reel appear in Explore."
    reel_url: String
    """
    Whether the reel has an audio track — Explore disables its unmute control
    when false. Null when there is no reel or the check could not answer.
    """
    reel_has_audio: Boolean
    pod_hits: Int!
    pod_attendees: [ID!]!
    "Seats taken — attendees plus every extra seat a multi-seat booking holds."
    seats_taken: Int!
    "True for a pod not over yet whose club is on something the caller picked in the sign-up survey."
    matches_interests: Boolean!
    """
    Seats a host has scanned in at the door, out of the seats booked.

    Attendance is not stored on the pod or the membership — it is the door scan
    on each EventTicket — so this is resolved live. It is what a completed pod
    settles on, which is why a pod's own detail view reports it beside the
    booking count rather than leaving the two to be reconciled elsewhere.
    """
    attendance: PodAttendanceSummary!
    "Seats still bookable (0 when the pod has unlimited spots)."
    seats_available: Int!
    "Users who liked this pod — powers the 'who liked' list (explore item 8)."
    liked_user_ids: [ID!]!
    pod_description: String!
    pod_date_time: String!
    "Required for a VIRTUAL pod — its window is the only thing that says when the meeting is over. A physical pod takes its end from the booked slot."
    pod_end_date_time: String
    pod_type: PodType!
    pod_amount: Int!
    pod_occurrence: PodOccurrence!
    series_id: ID @deprecated(reason: "Recurring pods are retired; always null.")
    series_index: Int @deprecated(reason: "Recurring pods are retired; always null.")
    series_total: Int @deprecated(reason: "Recurring pods are retired; always null.")
    series_role: PodSeriesRole @deprecated(reason: "Recurring pods are retired; always null.")
    series_parent_id: ID @deprecated(reason: "Recurring pods are retired; always null.")
    no_of_spots: Int!
    pod_info: String
    what_this_pod_offers: [String!]!
    available_perks: [String!]!
    payment_terms: String
    place_charges: [PodPlaceCharge!]!
    "Sum of the place charges marked mandatory: what everyone pays at the venue on top of the ticket."
    mandatory_charges_total: Float
    products_enabled: Boolean!
    product_requests: [PodProductRequest!]!
    product_cost_total: Float!
    ticket_discount_enabled: Boolean! @deprecated(reason: "The multi-ticket discount was removed. Always false.")
    ticket_discount_tiers: [PodTicketDiscountTier!]! @deprecated(reason: "The multi-ticket discount was removed. Always empty.")
    "The host offers members who stay on the pod page without booking a one-time discount (Smart Incentive). Always false on a free or zero-priced pod."
    smart_incentive_enabled: Boolean!
    "Percent off the ticket money that offer gives; 0 when switched off."
    smart_incentive_pct: Int!
    is_active: Boolean!
    """
    An admin took this pod off every member-facing surface. Not a cancellation:
    bookings already made stand, the pod is simply no longer offered.
    """
    is_hidden: Boolean!
    "The pod's club is hidden, which hides the pod with it until the club is shown again."
    hidden_by_club: Boolean!
    "Why this pod was hidden. Consoles only — every other audience reads null."
    hidden_reason: String
    "Why the pod's club was hidden, when that is what hides it. Consoles only."
    club_hidden_reason: String
    hidden_at: String
    "Staff marked this pod as a test event: business figures leave it out. Not the same as hidden."
    is_test: Boolean!
    is_deleted: Boolean!
    deleted_at: String
    venue_approval_status: PodVenueApproval!
    "What the venue said when it turned this pod down. Only the pod's hosts and staff read it; everyone else, and every pod that was not declined, reads null."
    venue_decline_reason: String
    "The fewest paid guests (the host's seat never counts) the host runs this venue-booked pod with: fewer by the booking cutoff and it is cancelled with a full refund. Null when the pod has no such check."
    min_paid_guests: Int
    "The fewest people (the host's seat counted) this pod needs: the highest of the activity's minimum, the venue's minimum guests and the pod's own minimum paid guests plus the host. 0 = no minimum."
    min_people: Int!
    "Which rule sets min_people. Null when no rule does."
    min_people_source: PodMinPeopleSource
    "The venue booking's agreement (contract) as the caller's side reads it — the pod's hosts the HOST side, the venue's owner the VENUE side, each with only their own payout. Null for everyone else and before both sides agreed."
    my_venue_agreement: VenueAgreementView
    "The Auto Pod offer this pod materialized from — null for ordinary pods."
    auto_pod_id: ID
    """
    The cancellation-risk sweep's last verdict on this pod, while it stands.
    Null is "no risk": the field is cleared the moment the pod is healthy,
    starts, is cancelled, or leaves the risk window. Admin only — every other
    audience reads null.
    """
    cancellation_risk: PodCancellationRiskFlag
    host_names: [String!]!
    "Invited co-hosts (view-only). Empty unless the pod's sub-category allows co-hosting."
    co_hosts: [PodCoHost!]!
    like_count: Int!
    liked_by_me: Boolean!
    comment_count: Int!
    completed_at: String
    created_at: String!
    updated_at: String!
  }

  "What the risk sweep stored on the pod — enough to tint a table row."
  type PodCancellationRiskFlag {
    at_risk: Boolean!
    evaluated_at: String!
    "Rupees short of covering the venue's booked slot price, as of evaluation."
    shortfall: Float!
    "Bookings at the current ticket price that would close the gap; null when bookings alone cannot."
    spots_needed: Int
    "When the host and club admins were last alerted; null until the first round."
    alerted_at: String
    alert_count: Int!
  }

  """
  Why a pod is, or is not, at risk of auto-cancellation. Only AT_RISK tints a
  row; the others say which gate stopped the check, so a page can explain a
  blank rather than show a green tick over a pod nobody is watching.
  """
  enum PodCancellationRiskState {
    AT_RISK
    HEALTHY
    "Admin > Pods > Pod Settings has auto-cancel switched off."
    AUTO_CANCEL_OFF
    "No booked venue slot price — nothing for the bookings to fall short of."
    NO_VENUE_COST
    "Cancelled, completed, not yet live, or already started."
    NOT_UPCOMING
    "Starts later than the risk window looks ahead."
    OUTSIDE_WINDOW
  }

  "The seats side of the risk: how full the pod is and what would close the gap."
  type PodCancellationRiskAttendees {
    booked_seats: Int!
    "0 means unlimited."
    total_spots: Int!
    seats_available: Int!
    "The GST-inclusive ticket price per spot."
    ticket_price: Float!
    "Bookings at that price that would lift the host side back to zero; null when bookings alone cannot (a free pod, or more seats than the pod has left)."
    spots_needed: Int
  }

  """
  The live cancellation-risk picture for one pod, computed now from the same
  waterfall the auto-cancel sweep decides on. Admin only.
  """
  type PodCancellationRisk {
    pod_id: ID!
    state: PodCancellationRiskState!
    at_risk: Boolean!
    hours_until_start: Float!
    "The auto-cancel lead window (hours before start) from Pod Settings."
    lead_hours: Int!
    "The risk window (hours before start) from Pod Settings."
    window_hours: Int!
    "Hours between repeat alerts to the host and club admins, from Pod Settings."
    alert_hours: Int!
    "The moment the sweep cancels this pod if it is still negative — the start minus the lead window. Null unless at risk."
    cancel_at: String
    currency_symbol: String!
    collected_total: Float!
    "The venue's booked slot price the pool has to cover."
    venue_amount: Float!
    "How far short the pod is — the host's loss, or what the ticket money (after Duncit's commission) must still raise to pass the venue's minimum business, whichever is larger."
    shortfall: Float!
    "The venue's minimum business for the people booked so far (Partners, Fees and Minimum Spend); 0 when none applies."
    venue_min_business: Float!
    "True when the ticket money collected, less Duncit's venue commission, is not more than venue_min_business — the pod has not reached the bookings it needs."
    below_min_business: Boolean!
    "The unclamped settlement waterfall on today's collections; all zeros for the states that never ran one."
    waterfall: PodFinanceWaterfall!
    attendees: PodCancellationRiskAttendees!
    alerted_at: String
    alert_count: Int!
    next_alert_at: String
  }

  type PodComment {
    id: ID!
    author_id: ID!
    author_name: String
    author_photo: String
    text: String!
    "How many users liked this comment (explore item 4 — comment reactions)."
    like_count: Int!
    "Whether the signed-in viewer liked this comment."
    liked_by_me: Boolean!
    created_at: String!
  }

  "Server-side table page for the shared table engine (podsTable / myHostPodsTable)."
  type PodTablePage {
    rows: [Pod!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Discover pods near you: a point, a radius and how many pods to show."
  input NearbyPodsInput {
    "The member's position (device location, or the chosen area's centre)."
    lat: Float!
    lng: Float!
    "1-25 km."
    radius_km: Float!
    "0-100 pods, nearest first; 0 shows none."
    limit: Int!
  }

  "A live pod (upcoming or on now) at a venue inside the radius, with where its pin goes."
  type NearbyPod {
    pod: Pod!
    "Straight-line distance from the point to the venue, in km (2 decimals)."
    distance_km: Float!
    "The venue's pin."
    lat: Float!
    lng: Float!
  }

  input PodFilterInput {
    club_id: ID
    venue_id: ID
    location_id: ID
    zone_name: String
    search: String
    is_active: Boolean
    host_user_id: ID
    "Only pods with an uploaded reel video (Explore feed)."
    has_reel: Boolean
    "true: only test events. false: leave test events out. Omitted: both."
    is_test: Boolean
  }

  input CreatePodInput {
    pod_id: String
    pod_title: String!
    pod_hosts_id: [ID!]!
    "The sub-category the host picked in step 2. Required to enforce the co-host cap."
    sub_category_id: ID
    "Users to invite as co-hosts. Capped by the sub-category's max_co_hosts."
    co_host_user_ids: [ID!]
    location_id: ID
    venue_id: ID
    venue_slot_id: ID
    "Offer to book the venue (instead of venue_slot_id): the host's window, guests and terms. The server prices and checks it; another partner's venue then accepts, rejects or counters."
    venue_offer: VenueOfferInput
    venue_booking: InstantBookingInput @deprecated(reason: "Venues are booked with an offer now (venue_offer). Refused with a message to update the app.")
    "An external venue, for a pod at a place Duncit has not onboarded: send no venue_id, slot or offer. The pod waits for Duncit's review."
    host_venue: HostVenueInput
    "The Pod Request whose confirmed slot this pod books (host only; the slot is adopted, no second venue approval)."
    partner_request_id: ID
    club_id: ID!
    zone_name: String
    pod_mode: PodMode
    meeting_platform: String
    meeting_url: String
    meeting_notes: String
    pod_hashtag: [String!]
    pod_images_and_videos: [PodMediaInput!]
    reel_url: String
    pod_attendees: [ID!]
    pod_description: String!
    pod_date_time: String!
    pod_end_date_time: String
    pod_type: PodType!
    "Required when a host makes the pod FREE (pod_type FREE): why it is free, and the host accepts Duncit's free policy."
    free_justification: FreeJustificationInput
    pod_amount: Int
    pod_occurrence: PodOccurrence
    no_of_spots: Int
    "Booked by an offer to a venue: the fewest paid guests (the host's seat never counts) the pod runs with. Checked at the booking cutoff — fewer, and the pod is cancelled with a full refund to every guest. 1 up to the spots less the host. Left out on a paid pod: the venue's own minimum less the host's seat, the same number the least payout is worked out at."
    min_paid_guests: Int
    pod_info: String
    what_this_pod_offers: [String!]
    available_perks: [String!]
    payment_terms: String
    place_charges: [PodPlaceChargeInput!]
    products_enabled: Boolean
    product_requests: [PodProductRequestInput!]
    ticket_discount_enabled: Boolean @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    ticket_discount_tiers: [PodTicketDiscountTierInput!] @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    "Offer a Smart Incentive. Ignored (stored off) on a free or zero-priced pod."
    smart_incentive_enabled: Boolean
    "Whole percent, 1 up to Loyalty's maximum. Required when smart_incentive_enabled is true."
    smart_incentive_pct: Int
    is_active: Boolean
  }

  input UpdatePodInput {
    pod_title: String
    pod_hosts_id: [ID!]
    location_id: ID
    venue_id: ID
    """
    Re-route the pod to a different slot (Admin / Club Admin edit at any stage).
    The slot is booked instantly at its price (no venue approval any more);
    the previously held slot is released. Omit to leave the
    pod's current booking untouched.
    """
    venue_slot_id: ID
    "Re-route onto an offer to a venue (portals). Placed before the old booking is released; another partner's venue must accept it."
    venue_offer: VenueOfferInput
    venue_booking: InstantBookingInput @deprecated(reason: "Venues are booked with an offer now (venue_offer). Refused with a message to update the app.")
    club_id: ID
    zone_name: String
    pod_mode: PodMode
    meeting_platform: String
    meeting_url: String
    meeting_notes: String
    pod_hashtag: [String!]
    pod_images_and_videos: [PodMediaInput!]
    reel_url: String
    pod_attendees: [ID!]
    pod_description: String
    pod_date_time: String
    pod_end_date_time: String
    pod_type: PodType
    "Required when a host makes the pod FREE (pod_type FREE): why it is free, and the host accepts Duncit's free policy."
    free_justification: FreeJustificationInput
    pod_amount: Int
    pod_occurrence: PodOccurrence
    no_of_spots: Int
    pod_info: String
    what_this_pod_offers: [String!]
    available_perks: [String!]
    payment_terms: String
    place_charges: [PodPlaceChargeInput!]
    products_enabled: Boolean
    product_requests: [PodProductRequestInput!]
    ticket_discount_enabled: Boolean @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    ticket_discount_tiers: [PodTicketDiscountTierInput!] @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    "Offer a Smart Incentive — omit both fields to leave it alone. Cleared when the pod becomes free or zero-priced."
    smart_incentive_enabled: Boolean
    smart_incentive_pct: Int
    is_active: Boolean
  }

  "What deleting a pod means for its audience — shown in the host's delete dialog."
  type HostPodDeleteImpact {
    "Attendees other than the pod's hosts."
    other_attendee_count: Int!
    "SUCCESS payments that will be marked for refund on delete."
    refundable_payment_count: Int!
    refund_total: Float!
    currency_symbol: String!
  }

  """
  How big a pod that already exists may be resized to, for the asking viewer.

  A live pod's slot is BOOKED, so venueAvailableSlots no longer returns it and
  no client can work the ceiling out for itself. Every resize surface reads this
  one answer, and the same rules guard the write.
  """
  type PodSpotLimits {
    "Spots the pod declares today."
    current: Int!
    "Lowest capacity this viewer may set."
    min: Int!
    "Highest capacity — the booked space's own capacity, when it has one."
    max: Int!
    "Seats already held: attendees plus every extra seat a booking bought."
    seats_taken: Int!
    "The booked space's capacity (0 = the pod books no capped space)."
    venue_capacity: Int!
    "The activity's own floor, from the club's sub-category (0 = none)."
    min_pax: Int!
    "True when there is a real range to drag across rather than a fixed number."
    slidable: Boolean!
    "False for a host — they may only ever raise a live pod's capacity."
    can_decrease: Boolean!
  }

  "The only fields a host may edit on their own pod."
  input HostUpdatePodInput {
    pod_title: String!
    pod_description: String!
    pod_images_and_videos: [PodMediaInput!]!
    reel_url: String
    """
    A bigger pod. Only ever upwards for a host, and never past the capacity of
    the space the pod booked — omit it to leave the capacity alone.
    """
    no_of_spots: Int
    ticket_discount_enabled: Boolean @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    ticket_discount_tiers: [PodTicketDiscountTierInput!] @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    "Offer a Smart Incentive — omit both fields to leave it alone."
    smart_incentive_enabled: Boolean
    smart_incentive_pct: Int
  }

  "Full edit + resubmission of a venue-rejected (DECLINED) pod. Booking state, hosts and club stay server-managed."
  input HostResubmitPodInput {
    pod_title: String
    location_id: ID
    venue_id: ID
    "A fresh slot to book."
    venue_slot_id: ID
    "A fresh offer to a venue: another partner's venue accepts, rejects or counters it."
    venue_offer: VenueOfferInput
    "Send the pod to Duncit's review again at an external venue (corrected details, or a switch to one)."
    host_venue: HostVenueInput
    zone_name: String
    pod_mode: PodMode
    meeting_platform: String
    meeting_url: String
    meeting_notes: String
    pod_hashtag: [String!]
    pod_images_and_videos: [PodMediaInput!]
    reel_url: String
    pod_description: String
    pod_date_time: String
    pod_end_date_time: String
    pod_type: PodType
    "Required when a host makes the pod FREE (pod_type FREE): why it is free, and the host accepts Duncit's free policy."
    free_justification: FreeJustificationInput
    pod_amount: Int
    pod_occurrence: PodOccurrence
    no_of_spots: Int
    "Booked by an offer to a venue: the fewest paid guests (the host's seat never counts) the pod runs with. Checked at the booking cutoff — fewer, and the pod is cancelled with a full refund to every guest. 1 up to the spots less the host. Left out on a paid pod: the venue's own minimum less the host's seat, the same number the least payout is worked out at."
    min_paid_guests: Int
    pod_info: String
    what_this_pod_offers: [String!]
    available_perks: [String!]
    payment_terms: String
    place_charges: [PodPlaceChargeInput!]
    products_enabled: Boolean
    product_requests: [PodProductRequestInput!]
    ticket_discount_enabled: Boolean @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    ticket_discount_tiers: [PodTicketDiscountTierInput!] @deprecated(reason: "The multi-ticket discount was removed. Ignored.")
    "Offer a Smart Incentive — omit both fields to leave it alone. Cleared when the pod becomes free or zero-priced."
    smart_incentive_enabled: Boolean
    smart_incentive_pct: Int
  }

  "A free pod, a pod whose venue was asked for free, or both — as Duncit audits it (Pods console > Free Arrangements)."
  type FreeArrangementRow {
    "The pod's document id."
    id: ID!
    pod_slug: String!
    pod_title: String!
    pod_type: PodType!
    pod_date_time: String
    "FREE_POD, FREE_VENUE or BOTH."
    kind: String!
    host_name: String!
    host_email: String!
    club_name: String!
    venue_name: String!
    "NONE, PENDING, APPROVED or DECLINED: the venue's answer."
    venue_approval_status: String!
    is_active: Boolean!
    cancelled: Boolean!
    created_at: String
    "Why the pod is free (FREE pods)."
    free_justification: FreeJustification
    "Why the venue was asked for free (free venue offers)."
    venue_free_justification: FreeJustification
  }

  "Server-side table page for the shared table engine (adminFreeArrangementsTable)."
  type FreeArrangementTablePage {
    rows: [FreeArrangementRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  """
  One upcoming pod as the public websites' home rail shows it: the card's
  facts and the two slugs mWeb's pod page lives at — nothing about members,
  hosts, venues or money beyond the ticket price.
  """
  type WebsitePod {
    id: ID!
    pod_id: String!
    club_slug: String!
    pod_title: String!
    pod_date_time: String!
    image_url: String
    zone_name: String
    pod_type: String!
    pod_amount: Float!
    "What every guest pays at the venue on top of the ticket."
    mandatory_charges_total: Float
  }

  """
  One pod's page as a search engine reads it: what mWeb's HTML server writes
  under the heading and into the page's schema.org Event. Only what the pod
  page shows any visitor — venue name and area, never an address line.
  """
  type WebsitePodPage {
    title: String!
    description: String!
    start: String!
    end: String
    virtual: Boolean!
    image_urls: [String!]!
    price: Float!
    currency: String!
    sold_out: Boolean!
    club_name: String!
    club_slug: String!
    canonical_path: String!
    venue_name: String
    locality: String
    city: String
    region: String
    country_code: String
  }

  "One pod page for mWeb's sitemap.xml."
  type WebsitePodSitemapEntry {
    path: String!
    updated_at: String
  }

  extend type Query {
    "Public: one pod's page for crawlers, by its club and pod slugs; null when there is no such public pod."
    websitePodPage(club_slug: String!, pod_slug: String!): WebsitePodPage
    "Public: every pod page still to come, for mWeb's sitemap.xml."
    websitePodSitemap: [WebsitePodSitemapEntry!]!
    """
    The soonest upcoming pods discovery would offer, for every Duncit website's
    home rail. Deliberately unauthenticated (a website visitor has no session);
    limit defaults to 12 and is capped at 24.
    """
    websiteUpcomingPods(limit: Int): [WebsitePod!]!
    "Pods console: every free pod and free venue booking with the host's justification, newest first (filters: pod_type, reason, venue_approval_status, is_active, pod_date_time, created_at)."
    adminFreeArrangementsTable(query: TableQueryInput): FreeArrangementTablePage!
    "What revoking this pod's cancellation would cost, and whether it is allowed."
    podRevokePreview(pod_doc_id: ID!, venue_slot_id: ID): PodRevokePreview!
    "The live cancellation-risk picture for one pod — the admin detail page's risk section."
    podCancellationRisk(pod_doc_id: ID!): PodCancellationRisk!
    pods(filter: PodFilterInput): [Pod!]!
    "Discover pods near you: live pods at venues within radius_km of a point, nearest first, at most limit."
    nearbyPods(input: NearbyPodsInput!): [NearbyPod!]!
    """
    The live pods a user has JOINED, newest first — what a profile's Joined
    Pods tab lists. Follows the posts/stories rule for a PRIVATE account: empty
    unless the viewer is the owner or a follower.
    """
    userJoinedPods(user_id: ID!): [Pod!]!
    """
    include_deleted also lists cancelled pods — honored for admin reviewers only.
    lifecycle narrows the page to one derived bucket; asking for CANCELLED is
    itself the opt-in to soft-deleted rows, again for reviewers only.
    """
    podsTable(
      query: TableQueryInput
      include_deleted: Boolean
      lifecycle: PodLifecycle
    ): PodTablePage!
    myHostPods(from: String, to: String): [Pod!]!
      @deprecated(reason: "Returns at most 200 pods and no total. Use myHostPodsTable with statuses / lifecycle; kept for older app versions.")
    """
    Table page over the caller's own hosted pods, with a server total.
    statuses (any of) and lifecycle narrow it to one Studio page: Your Pods
    (ACTIVE, or ACTIVE + COMPLETED for Past, by lifecycle), Requested Pods
    (AWAITING_VENUE / VENUE_REJECTED) and saved Draft Pods (DRAFT). Both are
    optional and additive; with neither every hosted pod comes back, as before.
    """
    myHostPodsTable(query: TableQueryInput, statuses: [PodRowStatus!], lifecycle: PodLifecycle): PodTablePage!
    """
    One pod. Past its end it takes no booking and the apps sell nothing on it:
    seats_taken is then how many joined, never how many attended, and
    seats_available and product stock are not on offer.
    include_deleted opens a cancelled pod too — honored for admin reviewers only.
    """
    pod(pod_doc_id: ID!, include_deleted: Boolean): Pod
    "One pod by the two slugs of its page link, read the way pod is."
    podBySlugs(club_slug: String!, pod_slug: String!): Pod
    podComments(pod_doc_id: ID!): [PodComment!]!
    "Location ids that currently have at least one live (active, not-yet-passed) pod."
    activePodLocationIds: [ID!]!
    hostPodDeleteImpact(pod_doc_id: ID!): HostPodDeleteImpact!
    "The range this pod may be resized within. Host, the pod's club admin, or an admin."
    podSpotLimits(pod_doc_id: ID!): PodSpotLimits!
    "Approved hosts in the same sub-category who can be invited as co-hosts. Excludes the caller and anyone already invited."
    coHostCandidates(sub_category_id: ID!, search: String, pod_doc_id: ID): [CoHostCandidate!]!
    "Pods where I am a co-host. status defaults to ACCEPTED; pass PENDING for my invites."
    myCoHostedPods(status: CoHostStatus): [Pod!]!
    "My own pods that carry at least one co-host."
    myPodsWithCoHosts: [Pod!]!
    """
    The photos and videos from one pod — the Upload Pod Media page, the link a
    host shares with the people who came, and the Complete Pod dialog all read
    this one board.
    """
    podMediaBoard(pod_doc_id: ID!): PodMediaBoard!
  }

  "Whether a cancellation refund has been paid out or is still only scheduled."
  enum PodRevokeRefundState {
    "The money is back with the payer. Revoking does not recover it."
    PAID
    "Scheduled for the pod's start and not yet paid. Revoking drops it."
    HELD
  }

  "Why a cancellation cannot be revoked."
  enum PodRevokeBlockedReason {
    "The pod is not cancelled — there is nothing to undo."
    NOT_CANCELLED
    "The pod's own date and time have passed; a cancellation is final from then on."
    POD_DATE_PASSED
    "The venue slot the pod held is gone or taken; pick a replacement slot (venue_slot_id)."
    REPLACEMENT_SLOT_REQUIRED
    "The replacement slot cannot carry this booking unchanged — see replacement_error."
    REPLACEMENT_SLOT_INVALID
    "The pod's products cannot be reserved again — see inventory_shortfalls."
    INVENTORY_SHORT
    "The booking cutoff has passed and the pod is short of its minimum paid guests."
    BELOW_MINIMUM_AFTER_CUTOFF
  }

  "Where the venue slot a cancelled pod held stands now."
  enum PodRevokeSlotState {
    "The pod holds no venue slot (online, or the venue declined)."
    NONE
    "The pod still holds its slot."
    HELD
    "The slot is free or kept for this pod, and reopening takes it back."
    RECLAIMABLE
    "Another booking has the slot; a replacement is needed."
    TAKEN
    "The slot no longer exists; a replacement is needed."
    MISSING
  }

  "A venue slot that can carry a reopened pod's booking."
  type PodRevokeSlot {
    id: ID!
    start_at: String!
    end_at: String!
    price: Float!
    space_label: String!
    capacity: Int!
  }

  "A product the reopened pod needs more of than is in stock."
  type PodRevokeInventoryShortfall {
    product_id: ID!
    product_name: String!
    needed: Int!
    available: Int!
  }

  "One payer's cancellation refund, as the revoke panel lists it."
  type PodRevokeRefund {
    payment_id: ID!
    user_id: ID
    user_name: String!
    user_email: String!
    amount: Float!
    currency_symbol: String!
    state: PodRevokeRefundState!
  }

  """
  What revoking a pod's cancellation would cost, before it is done.

  A Backout's own partial refund is excluded: it would have been paid whether or
  not the pod was cancelled, so it is not a price of undoing one.
  """
  type PodRevokePreview {
    pod_id: ID!
    pod_title: String!
    pod_date_time: String
    is_cancelled: Boolean!
    pod_end_date_time: String
    "True only when revokePodCancellation would succeed with the same venue_slot_id."
    can_revoke: Boolean!
    "The first of blocked_reasons, kept for older consoles."
    blocked_reason: PodRevokeBlockedReason
    "Every reason the pod cannot be reopened yet; empty when it can."
    blocked_reasons: [PodRevokeBlockedReason!]!
    "The audit note of the cancellation being undone."
    cancel_reason: String!
    cancelled_at: String
    refunds: [PodRevokeRefund!]!
    "Money already paid back. Reinstating the pod does not recover it."
    loss_total: Float!
    "Money scheduled but not yet paid. Revoking cancels it, so it costs nothing."
    held_total: Float!
    currency_symbol: String!
    slot_state: PodRevokeSlotState!
    original_slot_id: ID
    "Reopening needs a replacement venue slot (pass venue_slot_id)."
    requires_replacement_slot: Boolean!
    "The replacement slot asked about, when it is valid."
    replacement_slot: PodRevokeSlot
    "Why the replacement slot asked about cannot be used."
    replacement_error: String
    "Open slots at the pod's venue that cover its date and time at its agreed venue price."
    replacement_options: [PodRevokeSlot!]!
    "The venue has not approved the booking yet; the pod comes back offline until it does."
    needs_venue_approval: Boolean!
    "Bookings whose money the cancellation refunded: reopening removes them, it never restores them as paid seats."
    voided_booking_count: Int!
    "Paid seats the pod will have after reopening."
    paid_guests: Int!
    min_paid_guests: Int!
    "When paid guests are counted again under the current Pod Settings cutoff."
    next_cutoff_at: String
    "Short of min_paid_guests with the cutoff still ahead: it will be cancelled again then unless more people book."
    auto_cancel_risk: Boolean!
    inventory_shortfalls: [PodRevokeInventoryShortfall!]!
  }

  extend type Mutation {
    createPod(input: CreatePodInput!): Pod!
    createPartnerPod(input: CreatePodInput!): Pod!
    updatePod(pod_doc_id: ID!, input: UpdatePodInput!): Pod!
    hostUpdatePod(pod_doc_id: ID!, input: HostUpdatePodInput!): Pod!
    "Host fully edits a venue-rejected pod and resubmits the booking request (no new pod)."
    hostResubmitPod(pod_doc_id: ID!, input: HostResubmitPodInput!): Pod!
    hostDeletePod(pod_doc_id: ID!, reason_subject: String!, reason_note: String): Boolean!
    addPodStatus(pod_doc_id: ID!, media: PodMediaInput!): Pod!
    "Adds photos/videos from the pod. Host, or anyone marked present at it."
    addPodPartyMedia(pod_doc_id: ID!, media: [PodMediaInput!]!): PodMediaBoard!
    "Takes one item down — your own, or any of them if you host the pod."
    removePodPartyMedia(pod_doc_id: ID!, url: String!): PodMediaBoard!
    deletePod(pod_doc_id: ID!): Boolean!
    """
    Reopen a cancelled pod (same id, link, likes and comments). It takes back the
    venue slot it held, or the replacement venue_slot_id when that slot is gone or
    taken (same venue, covering the original date and time, at the agreed venue
    price), and re-reserves its product stock. Refunds already paid out are NOT
    reversed and those bookings are removed; held refunds are dropped and those
    bookings stand. Read podRevokePreview first: it refuses for the same reasons.
    """
    revokePodCancellation(pod_doc_id: ID!, venue_slot_id: ID): Pod!
    """
    Hide a pod from every member-facing surface, or show it again. A reason is
    required to hide. Existing bookings are untouched either way. Showing a pod
    whose club is hidden lifts only the pod's own flag — it stays hidden with
    the club.
    """
    setPodHidden(pod_doc_id: ID!, hidden: Boolean!, reason: String): Pod!
    """
    Staff: mark a pod as a test event, or as a real one again. A test event is
    left out of the venue and club studio figures (Events conducted, Upcoming,
    Live now, totals). Bookings, payments and visibility are untouched.
    """
    setPodTestEvent(pod_doc_id: ID!, is_test: Boolean!): Pod!
    incrementPodHits(pod_doc_id: ID!): Pod!
    togglePodLike(pod_doc_id: ID!): Pod!
    addPodComment(pod_doc_id: ID!, text: String!): PodComment!
    "Like/unlike a pod comment — returns the updated comment (explore item 4)."
    togglePodCommentLike(pod_doc_id: ID!, comment_id: ID!): PodComment!
    deletePodComment(pod_doc_id: ID!, comment_id: ID!): Boolean!
    generateMeetingLink(
      platform: String!
      title: String!
      start: String!
      end: String
    ): MeetingLinkResult!
    "Primary host invites a co-host. Enforces the sub-category's allow_co_hosts + max_co_hosts."
    inviteCoHost(pod_doc_id: ID!, user_id: ID!): Pod!
    "Primary host withdraws an invite / removes a co-host."
    removeCoHost(pod_doc_id: ID!, user_id: ID!): Pod!
    "The invited user accepts or declines."
    respondToCoHostInvite(pod_doc_id: ID!, accept: Boolean!): Pod!
  }

  type MeetingLinkResult {
    ok: Boolean!
    url: String
    message: String
    requires_oauth: Boolean
  }

  "How many pods there are and what state they are in, right now."
  type PodDashboardTotals {
    total: Int!
    upcoming: Int!
    completed: Int!
    cancelled: Int!
    awaiting_venue: Int!
    live_today: Int!
  }

  "Seats sold against seats offered."
  type PodDashboardSeats {
    spots_total: Int!
    seats_filled: Int!
    occupancy_pct: Float!
  }

  type PodDashboardMoney {
    revenue_total: Float!
    payments_count: Int!
    refunded_total: Float!
    average_ticket: Float!
  }

  "What guests scored pods on in the window — reuses the rating aspects."
  type PodDashboardRatings {
    total: Int!
    overall_average: Float!
    aspects: [PodAspectRating!]!
  }

  type PodDashboardPod {
    id: ID!
    pod_id: String!
    title: String!
    starts_at: String
    spots: Int!
    filled: Int!
    rating_average: Float
    rating_count: Int!
    "How many times it was opened (pod_hits)."
    views: Int!
    "The fewest people it needs (Pod.min_people). Only the below_minimum list fills it; 0 elsewhere."
    min_people: Int!
  }

  type PodDashboardDay {
    date: String!
    count: Int!
  }

  "One slice of the pods dated in the window: by type (PAID / FREE), mode (PHYSICAL / VIRTUAL) or activity (a sub-category id, its name as label)."
  type PodDashboardSlice {
    key: String!
    label: String!
    count: Int!
    "Seats booked across those pods."
    seats: Int!
  }

  "Money pods took on one day (successful payments)."
  type PodDashboardAmountDay {
    date: String!
    amount: Float!
  }

  "Live counts of upcoming pods that need someone to act."
  type PodDashboardAttention {
    "Flagged by the cancellation-risk sweep."
    at_risk: Int!
    "Fewer people booked than the pod's minimum (Pod.min_people)."
    below_minimum: Int!
  }

  type PodDashboard {
    "The window the money, ratings and trend cover. Counts are always live."
    days: Int!
    totals: PodDashboardTotals!
    seats: PodDashboardSeats!
    money: PodDashboardMoney!
    ratings: PodDashboardRatings!
    top_rated: [PodDashboardPod!]!
    "Rated pods that scored below four — what to look at first."
    needs_attention: [PodDashboardPod!]!
    upcoming: [PodDashboardPod!]!
    created_trend: [PodDashboardDay!]!
    by_type: [PodDashboardSlice!]!
    by_mode: [PodDashboardSlice!]!
    "The activities with the most pods in the window (top 8)."
    by_category: [PodDashboardSlice!]!
    revenue_trend: [PodDashboardAmountDay!]!
    "Pods dated in the window that were opened most."
    most_viewed: [PodDashboardPod!]!
    "Upcoming pods below their minimum people, soonest first."
    below_minimum: [PodDashboardPod!]!
    attention: PodDashboardAttention!
  }

  "One person who opened a pod, or everyone who opened it without signing in (anonymous)."
  type PodViewer {
    "Null for the anonymous row."
    user_id: ID
    name: String
    username: String
    photo: String
    "Views made without signing in, all on this one row."
    anonymous: Boolean!
    "How many times they opened the pod."
    views: Int!
    first_viewed_at: String!
    last_viewed_at: String!
  }

  "Who opened a pod (its views / hits), newest first."
  type PodViewersPage {
    "Every view counted (pod_hits)."
    total_views: Int!
    signed_in_views: Int!
    anonymous_views: Int!
    "Views counted before viewers were recorded: nobody is known for them."
    untracked_views: Int!
    "Distinct signed-in people who opened it."
    viewers: Int!
    rows: [PodViewer!]!
    total_rows: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "Pods console: who opened a pod (page from 1, page_size up to 100)."
    podViewers(pod_doc_id: ID!, page: Int, page_size: Int): PodViewersPage!
    "The Admin panel's Pods dashboard, in one read."
    podDashboard(days: Int): PodDashboard!
    "The caller's Minimum Advance Days for Pod Creation: their own host override from the Hosts console, else the Pod Settings value. A new pod must start on or after the day this many calendar days from today."
    myPodMinAdvanceDays: Int!
  }
`;
