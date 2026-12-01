/** Loyalty > Commission Offers — the console's fields. */
export const commissionOfferAdminTypeDefs = /* GraphQL */ `
  enum CommissionOfferStatus {
    DRAFT
    ACTIVE
    PAUSED
    ENDED
  }

  "A ready-made group of hosts or venues."
  enum CommissionOfferGroup {
    "Every approved host."
    ALL_HOSTS
    "Approved hosts who have never hosted a pod."
    NEW_HOSTS
    "Approved hosts who have hosted at least one pod."
    EXISTING_HOSTS
    "Every approved venue."
    ALL_VENUES
  }

  "How a message to one member went."
  enum CommissionOfferMessageState {
    PENDING
    SENT
    "The channel is off, or the member has no address, or opted out."
    SKIPPED
    FAILED
  }

  type CommissionOffer {
    id: ID!
    name: String!
    description: String!
    status: CommissionOfferStatus!
    state: CommissionOfferState!
    "Percent off each charge in components; 100 = Duncit takes none of it."
    discount_pct: Float!
    components: [CommissionComponent!]!
    "How many pods each host or venue may use it on."
    pods_per_member: Int!
    starts_at: String!
    ends_at: String!
    notify_email: Boolean!
    notify_whatsapp: Boolean!
    published_at: String
    members_count: Int!
    "Members who have used it on at least one pod."
    members_used_count: Int!
    "Pods carrying it, settled or still to run."
    pods_count: Int!
    "What Duncit has not earned on the pods that settled (rupees)."
    waived_total: Float!
    created_at: String!
    updated_at: String!
  }

  type CommissionOfferTablePage {
    rows: [CommissionOffer!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CommissionOfferMember {
    id: ID!
    kind: CommissionOfferKind!
    user_id: ID!
    name: String!
    email: String!
    venue_id: ID
    venue_name: String!
    "ACTIVE, or REMOVED: pods already created with the offer keep it."
    status: String!
    pods_used: Int!
    pods_limit: Int!
    email_state: CommissionOfferMessageState!
    whatsapp_state: CommissionOfferMessageState!
    in_app_state: CommissionOfferMessageState!
    message_error: String!
    messaged_at: String
    added_at: String!
  }

  type CommissionOfferMemberTablePage {
    rows: [CommissionOfferMember!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One pod's use of one offer, and — once it settled — what it cost Duncit."
  type CommissionOfferUsage {
    id: ID!
    offer_id: ID!
    offer_name: String!
    kind: CommissionOfferKind!
    user_id: ID!
    name: String!
    venue_name: String!
    pod_id: ID!
    pod_title: String!
    discount_pct: Float!
    components: [CommissionComponent!]!
    "RESERVED: the pod has it. REDEEMED: the pod settled. RELEASED: given back."
    status: String!
    reserved_at: String!
    settled_at: String
    release_reason: String!
    pod_revenue: Float!
    host_receives: Float!
    venue_receives: Float!
    waived_platform_fee: Float!
    waived_host_commission: Float!
    waived_venue_commission: Float!
    waived_club_admin: Float!
    "Platform fee plus both commissions."
    waived_duncit: Float!
  }

  type CommissionOfferUsageTablePage {
    rows: [CommissionOfferUsage!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A host or a venue that can be added to an offer."
  type CommissionOfferCandidate {
    "The host's user id, or the venue's id."
    id: ID!
    kind: CommissionOfferKind!
    name: String!
    "The host's email, or the venue's city and owner."
    detail: String!
    already_added: Boolean!
  }

  type CommissionOfferGroupCount {
    group: CommissionOfferGroup!
    count: Int!
  }

  "One of Marketing's saved audience lists."
  type CommissionOfferAudienceList {
    id: ID!
    name: String!
    "Everybody on it; its hosts, and the venues its members own, are who is added."
    count: Int!
  }

  type CommissionOfferGroups {
    groups: [CommissionOfferGroupCount!]!
    audience_lists: [CommissionOfferAudienceList!]!
  }

  type CommissionOfferMonth {
    "YYYY-MM"
    month: String!
    "Pods created with an offer that month."
    pods: Int!
    "What Duncit did not earn on pods that settled that month."
    waived: Float!
  }

  type CommissionOfferCampaignStats {
    offer_id: ID!
    name: String!
    state: CommissionOfferState!
    discount_pct: Float!
    members: Int!
    members_used: Int!
    adoption_pct: Float!
    pods: Int!
    waived: Float!
  }

  type CommissionOfferTopMember {
    kind: CommissionOfferKind!
    user_id: ID!
    name: String!
    venue_name: String!
    pods: Int!
    waived: Float!
  }

  type CommissionOfferMessageStats {
    email_sent: Int!
    email_failed: Int!
    whatsapp_sent: Int!
    whatsapp_failed: Int!
  }

  type CommissionOfferStats {
    currency_symbol: String!
    offers_total: Int!
    offers_running: Int!
    hosts_invited: Int!
    venues_invited: Int!
    members_invited: Int!
    "Hosts and venues with at least one pod on an offer."
    members_used: Int!
    adoption_pct: Float!
    pods_total: Int!
    "Created with an offer and not settled yet: no money is counted for them."
    pods_in_progress: Int!
    pods_settled: Int!
    "Gave their offer back: cancelled, turned free, or no longer the member's."
    pods_released: Int!
    "With a 100% offer."
    free_pods: Int!
    free_members: Int!
    reduced_pods: Int!
    reduced_members: Int!
    "Ticket money the settled pods were settled on."
    pod_revenue: Float!
    host_earned: Float!
    venue_earned: Float!
    "What Duncit did not earn: platform fee plus both commissions."
    waived_duncit: Float!
    waived_platform_fee: Float!
    waived_host_commission: Float!
    waived_venue_commission: Float!
    "The club admins' cut that was not taken."
    waived_club_admin: Float!
    messages: CommissionOfferMessageStats!
    monthly: [CommissionOfferMonth!]!
    campaigns: [CommissionOfferCampaignStats!]!
    top_members: [CommissionOfferTopMember!]!
  }

  type CommissionOfferAddResult {
    offer: CommissionOffer!
    "Approved hosts and venues the request matched."
    matched: Int!
    "Of those, how many were not on the offer already."
    added: Int!
  }

  "Who an add would reach, before it is made."
  type CommissionOfferAddPreview {
    "Approved hosts and venues the request names."
    matched: Int!
    "Of those, how many are on the offer already."
    already_members: Int!
    new_hosts: Int!
    new_venues: Int!
    "Whether the new ones would be emailed and messaged at once."
    messaged_now: Boolean!
  }

  input CommissionOfferInput {
    "3 to 80 characters."
    name: String!
    "At most 600 characters; members read it in their email."
    description: String
    "A whole percent, 1 to 100. 100 = Duncit takes nothing."
    discount_pct: Int!
    "At least one Duncit charge to reduce."
    components: [CommissionComponent!]!
    "How many pods each member may use it on, 1 to 100."
    pods_per_member: Int!
    "ISO instants. Pods created between them use the offer."
    starts_at: String!
    ends_at: String!
    notify_email: Boolean
    notify_whatsapp: Boolean
  }

  "At least one of these must name somebody."
  input CommissionOfferAddMembersInput {
    host_user_ids: [ID!]
    venue_ids: [ID!]
    groups: [CommissionOfferGroup!]
    "Marketing's saved audience lists."
    audience_list_ids: [ID!]
  }

  extend type Query {
    "Loyalty: the commission offer campaigns."
    commissionOffersTable(query: TableQueryInput): CommissionOfferTablePage!
    "Loyalty: one commission offer campaign."
    commissionOffer(id: ID!): CommissionOffer!
    "Loyalty: the hosts and venues a campaign was given to, with how their messages went."
    commissionOfferMembersTable(offer_id: ID!, query: TableQueryInput): CommissionOfferMemberTablePage!
    "Loyalty: the pods that used an offer — one campaign's, or every one's."
    commissionOfferUsagesTable(offer_id: ID, query: TableQueryInput): CommissionOfferUsageTablePage!
    "Loyalty: approved hosts (or venues) to add, by name, email, phone or city. Empty for a term under two characters."
    commissionOfferCandidates(kind: CommissionOfferKind!, term: String!, offer_id: ID): [CommissionOfferCandidate!]!
    "Loyalty: the ready-made groups with how many each holds, and Marketing's saved audience lists."
    commissionOfferGroups: CommissionOfferGroups!
    "Loyalty: who adding these would reach, without adding anybody: how many match, are on it already, would be new, and whether they would be messaged at once."
    commissionOfferAddPreview(id: ID!, input: CommissionOfferAddMembersInput!): CommissionOfferAddPreview!
    "Loyalty: who was given an offer, who used it and what it cost Duncit — every campaign, or one. months bounds the month-by-month series."
    commissionOfferStats(offer_id: ID, months: Int): CommissionOfferStats!
  }

  extend type Mutation {
    "Loyalty: save a new campaign as a draft. Nobody is told until it is published."
    createCommissionOffer(input: CommissionOfferInput!): CommissionOffer!
    "Loyalty: edit a campaign. Once published its discount, charges and start are fixed and its pods can only be raised."
    updateCommissionOffer(id: ID!, input: CommissionOfferInput!): CommissionOffer!
    "Loyalty: publish (ACTIVE, which emails and messages every member), pause, resume or end a campaign. Pods already created with it keep it."
    setCommissionOfferStatus(id: ID!, status: CommissionOfferStatus!): CommissionOffer!
    "Loyalty: delete a campaign that is still a draft."
    deleteCommissionOffer(id: ID!): Boolean!
    "Loyalty: give a campaign to more hosts and venues. On a published campaign they are emailed and messaged at once."
    addCommissionOfferMembers(id: ID!, input: CommissionOfferAddMembersInput!): CommissionOfferAddResult!
    "Loyalty: take a host or a venue off a campaign. Pods they already created with it keep it."
    removeCommissionOfferMember(member_id: ID!): Boolean!
    "Loyalty: send a member whichever of the offer's messages has not reached them."
    resendCommissionOfferMessages(member_id: ID!): Boolean!
  }
`;
