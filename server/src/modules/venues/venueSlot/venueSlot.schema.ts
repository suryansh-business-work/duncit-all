export const venueSlotTypeDefs = /* GraphQL */ `
  enum VenueSlotStatus {
    AVAILABLE
    PENDING
    BOOKED
    BLOCKED
  }

  "A PENDING slot hold awaiting the venue owner's decision, with pod + host contact."
  type VenueSlotRequest {
    """
    Seconds left, when this was answered, until the request cancels itself
    unanswered: its offer's deadline, else the slot's start. Counted on the
    server, so a wrong device clock cannot move it. 0 once it has passed.
    """
    auto_cancel_in_seconds: Int
    slot_id: ID!
    venue_id: ID!
    venue_name: String!
    start_at: String!
    end_at: String!
    "True for a whole-day / whole-date-range booking."
    whole_day: Boolean!
    "The slot's price. 0 when pod_is_free — the platform quotes the venue nothing."
    price: Int!
    "How price is read: the whole slot, per hour or per person."
    pricing_mode: SlotPricingMode!
    overtime_rate: Int!
    """
    True when the requesting pod is FREE: the host settles the venue's charges
    directly, off the platform. Show the free-pod notice instead of any amount.
    """
    pod_is_free: Boolean!
    requested_at: String!
    pod_id: ID!
    pod_title: String!
    pod_description: String!
    host_name: String!
    host_email: String!
    host_phone: String!
    series_id: ID @deprecated(reason: "Recurring pods are retired; always null.")
    series_index: Int @deprecated(reason: "Recurring pods are retired; always null.")
    series_total: Int @deprecated(reason: "Recurring pods are retired; always null.")
  }

  "The owner's answer to a booking request. NONE = still waiting."
  enum VenueSlotDecisionKind {
    NONE
    APPROVED
    DECLINED
  }

  """
  One booking request with the venue's money on it — powers the decision page
  the request email links to. Readable before AND after the decision, so a
  re-opened link shows the outcome instead of an error.
  """
  type VenueSlotDecision {
    slot_id: ID!
    venue_id: ID!
    venue_name: String!
    start_at: String!
    end_at: String!
    "True for a whole-day / whole-date-range booking."
    whole_day: Boolean!
    "The slot's gross price, before Duncit's venue commission. 0 when pod_is_free."
    price: Int!
    pricing_mode: SlotPricingMode!
    overtime_rate: Int!
    """
    True when the requesting pod is FREE: the host settles the venue's charges
    directly, off the platform, so price, venue_commission_amount and
    venue_receives are all 0. Show the free-pod notice instead of the earnings.
    """
    pod_is_free: Boolean!
    "The venue space this slot is for ('' = whole venue)."
    space_label: String!
    requested_at: String!
    pod_id: ID!
    pod_title: String!
    pod_description: String!
    host_name: String!
    host_email: String!
    host_phone: String!
    decision: VenueSlotDecisionKind!
    decided_at: String
    "Set only when the owner declined and gave a reason."
    decline_reason: String!
    "Duncit's commission on the venue's side — the venue's only deduction."
    venue_commission_pct: Float!
    venue_commission_amount: Float!
    "What the venue takes home if the pod sells out; the slot price is a ceiling."
    venue_receives: Float!
  }

  "How a slot's price is read: the whole slot, per hour, or per person."
  enum SlotPricingMode {
    FLAT
    HOURLY
    PER_PAX
  }

  type VenueSlot {
    id: ID!
    venue_id: ID!
    venue_name: String
    start_at: String!
    end_at: String!
    "True for a whole-day / whole-date-range booking — render 'Whole day' instead of clock times."
    whole_day: Boolean!
    "Rupees: the whole slot (FLAT), per hour (HOURLY) or per person (PER_PAX)."
    price: Int!
    pricing_mode: SlotPricingMode!
    "Rupees per hour the pod runs past the slot's end. 0 = none."
    overtime_rate: Int!
    "The venue space/capacity-item this slot is for ('' = whole venue)."
    space_label: String!
    "Guests this slot can hold (0 = unset/whole venue)."
    capacity: Int!
    status: VenueSlotStatus!
    booked_by_pod_id: ID
    booked_pod_title: String
    notes: String!
    created_at: String!
  }

  input CreateVenueSlotInput {
    start_at: String!
    end_at: String!
    "Mark this slot as a whole-day (or whole-date-range) booking (defaults to false)."
    whole_day: Boolean
    price: Int
    "How price is read (defaults to FLAT)."
    pricing_mode: SlotPricingMode
    overtime_rate: Int
    notes: String
    "The venue space this slot is for ('' = whole venue). Slots in different spaces may share a time."
    space_label: String
    "Guests this slot holds (defaults to 0)."
    capacity: Int
  }

  """
  How a new slot that overlaps an existing one in the SAME space is resolved.
  Slots in different spaces never conflict — two courts may share a time window.
  """
  enum VenueSlotConflictMode {
    "Reject the whole request — nothing is created. The default."
    FAIL
    "Drop the colliding new slots and create the rest."
    SKIP
    """
    Delete the colliding slots and create the new ones in their place. A BOOKED
    slot, or one holding a PENDING request, is never deleted: the new slots
    that collide with one are dropped instead.
    """
    REPLACE
  }

  input BulkCreateVenueSlotsInput {
    venue_id: ID!
    slots: [CreateVenueSlotInput!]!
    "What to do when a new slot overlaps an existing one (defaults to FAIL)."
    on_conflict: VenueSlotConflictMode
  }

  input UpdateVenueSlotInput {
    start_at: String
    end_at: String
    price: Int
    pricing_mode: SlotPricingMode
    overtime_rate: Int
    notes: String
    block: Boolean
  }

  type BulkSlotResult {
    matched: Int!
    affected: Int!
    skipped: Int!
  }

  "Filter for bulk slot ops — only non-booked slots; from defaults to now so history is never touched."
  input BulkDeleteVenueSlotsInput {
    venue_id: ID!
    from: String
    to: String
    weekdays: [Int!]
  }

  input BulkUpdateVenueSlotsInput {
    venue_id: ID!
    from: String
    to: String
    weekdays: [Int!]
    set_price: Int
    block: Boolean
    shift_minutes: Int
    set_duration_minutes: Int
  }

  extend type Query {
    venueSlots(venue_id: ID!, from: String, to: String): [VenueSlot!]!
    "partner_request_id: also return the slot that Pod Request holds (its host only) — Create Pod step 3 shows it as picked."
    venueAvailableSlots(venue_id: ID!, from: String, partner_request_id: ID): [VenueSlot!]!
    "Onboarding/admin: all slots for any venue (role-gated, no owner check)."
    adminVenueSlots(venue_id: ID!, from: String, to: String): [VenueSlot!]!
    "Owner: pending booking requests across their venues (or one venue)."
    venueSlotRequests(venue_id: ID): [VenueSlotRequest!]!
    "Owner: how many of those requests wait on the venue's answer (the console's sidebar badge)."
    venueSlotRequestCount(venue_id: ID): Int!

    "Owner: one request with its earnings, for the decision page linked from the request email."
    venueSlotDecision(slot_id: ID!): VenueSlotDecision!
  }

  extend type Mutation {
    createVenueSlots(input: BulkCreateVenueSlotsInput!): [VenueSlot!]!
    updateVenueSlot(slot_id: ID!, input: UpdateVenueSlotInput!): VenueSlot!
    deleteVenueSlot(slot_id: ID!): Boolean!
    "Bulk-manage a venue's upcoming non-booked slots (owner-scoped)."
    bulkDeleteVenueSlots(input: BulkDeleteVenueSlotsInput!): BulkSlotResult!
    bulkUpdateVenueSlots(input: BulkUpdateVenueSlotsInput!): BulkSlotResult!
    "Owner approves a pending booking request — the pod goes live. round: the offer round read (refused when the terms changed since)."
    approveVenueSlotRequest(slot_id: ID!, round: Int): VenueSlot!
    "Owner declines a pending booking request — the slot frees up again. round: the offer round read."
    declineVenueSlotRequest(slot_id: ID!, reason: String, round: Int): VenueSlot!
    "Onboarding/admin slot management for any venue (role-gated)."
    adminCreateVenueSlots(input: BulkCreateVenueSlotsInput!): [VenueSlot!]!
    adminUpdateVenueSlot(slot_id: ID!, input: UpdateVenueSlotInput!): VenueSlot!
    adminDeleteVenueSlot(slot_id: ID!): Boolean!
  }
`;
