import { gql } from '@apollo/client';

/** The Duncit charges an offer can reduce, in the order the waterfall takes them. */
export const COMMISSION_COMPONENTS = ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'] as const;
export type CommissionComponent = (typeof COMMISSION_COMPONENTS)[number];

export type OfferKind = 'HOST' | 'VENUE';
export type OfferStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';
export type OfferState = 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'PAUSED' | 'ENDED';
export type MessageState = 'PENDING' | 'SENT' | 'SKIPPED' | 'FAILED';
export type UsageStatus = 'RESERVED' | 'REDEEMED' | 'RELEASED';
export type OfferGroup = 'ALL_HOSTS' | 'NEW_HOSTS' | 'EXISTING_HOSTS' | 'ALL_VENUES';

/** One campaign, as the console reads it. */
export interface CommissionOffer {
  id: string;
  name: string;
  description: string;
  status: OfferStatus;
  state: OfferState;
  discount_pct: number;
  components: CommissionComponent[];
  pods_per_member: number;
  starts_at: string;
  ends_at: string;
  notify_email: boolean;
  notify_whatsapp: boolean;
  published_at: string | null;
  members_count: number;
  members_used_count: number;
  pods_count: number;
  waived_total: number;
  created_at: string;
  updated_at: string;
}

export interface CommissionOfferInput {
  name: string;
  description: string;
  discount_pct: number;
  components: CommissionComponent[];
  pods_per_member: number;
  starts_at: string;
  ends_at: string;
  notify_email: boolean;
  notify_whatsapp: boolean;
}

/** A host or a venue a campaign was given to. */
export interface OfferMember {
  id: string;
  kind: OfferKind;
  user_id: string;
  name: string;
  email: string;
  venue_id: string | null;
  venue_name: string;
  status: 'ACTIVE' | 'REMOVED';
  pods_used: number;
  pods_limit: number;
  email_state: MessageState;
  whatsapp_state: MessageState;
  in_app_state: MessageState;
  message_error: string;
  messaged_at: string | null;
  added_at: string;
}

/** One pod's use of one offer. */
export interface OfferUsage {
  id: string;
  offer_id: string;
  offer_name: string;
  kind: OfferKind;
  user_id: string;
  name: string;
  venue_name: string;
  pod_id: string;
  pod_title: string;
  discount_pct: number;
  status: UsageStatus;
  reserved_at: string;
  settled_at: string | null;
  pod_revenue: number;
  host_receives: number;
  venue_receives: number;
  waived_club_admin: number;
  waived_duncit: number;
}

/** A host or a venue the add dialog can offer. */
export interface OfferCandidate {
  id: string;
  kind: OfferKind;
  name: string;
  detail: string;
  already_added: boolean;
}

export interface OfferAudienceList {
  id: string;
  name: string;
  count: number;
}

export interface OfferGroups {
  groups: { group: OfferGroup; count: number }[];
  audience_lists: OfferAudienceList[];
}

export interface AddMembersInput {
  host_user_ids: string[];
  venue_ids: string[];
  groups: OfferGroup[];
  audience_list_ids: string[];
}

export interface OfferMonth {
  month: string;
  pods: number;
  waived: number;
}

export interface OfferCampaignStats {
  offer_id: string;
  name: string;
  state: OfferState;
  discount_pct: number;
  members: number;
  members_used: number;
  adoption_pct: number;
  pods: number;
  waived: number;
}

export interface OfferTopMember {
  kind: OfferKind;
  user_id: string;
  name: string;
  venue_name: string;
  pods: number;
  waived: number;
}

/** Totals are all-time; `monthly` covers the window the dashboard asked for. */
export interface CommissionOfferStats {
  currency_symbol: string;
  offers_total: number;
  offers_running: number;
  hosts_invited: number;
  venues_invited: number;
  members_invited: number;
  members_used: number;
  adoption_pct: number;
  pods_total: number;
  pods_in_progress: number;
  pods_settled: number;
  pods_released: number;
  free_pods: number;
  free_members: number;
  reduced_pods: number;
  reduced_members: number;
  pod_revenue: number;
  host_earned: number;
  venue_earned: number;
  waived_duncit: number;
  waived_platform_fee: number;
  waived_host_commission: number;
  waived_venue_commission: number;
  waived_club_admin: number;
  messages: { email_sent: number; email_failed: number; whatsapp_sent: number; whatsapp_failed: number };
  monthly: OfferMonth[];
  campaigns: OfferCampaignStats[];
  top_members: OfferTopMember[];
}

const OFFER_FIELDS = `
  id
  name
  description
  status
  state
  discount_pct
  components
  pods_per_member
  starts_at
  ends_at
  notify_email
  notify_whatsapp
  published_at
  members_count
  members_used_count
  pods_count
  waived_total
  created_at
  updated_at
`;

export const COMMISSION_OFFERS_TABLE = gql`
  query LoyaltyCommissionOffersTable($query: TableQueryInput) {
    commissionOffersTable(query: $query) {
      total
      page
      page_size
      rows {
        ${OFFER_FIELDS}
      }
    }
  }
`;

export const COMMISSION_OFFER = gql`
  query LoyaltyCommissionOffer($id: ID!) {
    commissionOffer(id: $id) {
      ${OFFER_FIELDS}
    }
  }
`;

export const COMMISSION_OFFER_MEMBERS_TABLE = gql`
  query LoyaltyCommissionOfferMembersTable($offer_id: ID!, $query: TableQueryInput) {
    commissionOfferMembersTable(offer_id: $offer_id, query: $query) {
      total
      page
      page_size
      rows {
        id
        kind
        user_id
        name
        email
        venue_id
        venue_name
        status
        pods_used
        pods_limit
        email_state
        whatsapp_state
        in_app_state
        message_error
        messaged_at
        added_at
      }
    }
  }
`;

export const COMMISSION_OFFER_USAGES_TABLE = gql`
  query LoyaltyCommissionOfferUsagesTable($offer_id: ID, $query: TableQueryInput) {
    commissionOfferUsagesTable(offer_id: $offer_id, query: $query) {
      total
      page
      page_size
      rows {
        id
        offer_id
        offer_name
        kind
        user_id
        name
        venue_name
        pod_id
        pod_title
        discount_pct
        status
        reserved_at
        settled_at
        pod_revenue
        host_receives
        venue_receives
        waived_club_admin
        waived_duncit
      }
    }
  }
`;

export const COMMISSION_OFFER_CANDIDATES = gql`
  query LoyaltyCommissionOfferCandidates($kind: CommissionOfferKind!, $term: String!, $offer_id: ID) {
    commissionOfferCandidates(kind: $kind, term: $term, offer_id: $offer_id) {
      id
      kind
      name
      detail
      already_added
    }
  }
`;

export const COMMISSION_OFFER_GROUPS = gql`
  query LoyaltyCommissionOfferGroups {
    commissionOfferGroups {
      groups {
        group
        count
      }
      audience_lists {
        id
        name
        count
      }
    }
  }
`;

export const COMMISSION_OFFER_STATS = gql`
  query LoyaltyCommissionOfferStats($offer_id: ID, $months: Int) {
    commissionOfferStats(offer_id: $offer_id, months: $months) {
      currency_symbol
      offers_total
      offers_running
      hosts_invited
      venues_invited
      members_invited
      members_used
      adoption_pct
      pods_total
      pods_in_progress
      pods_settled
      pods_released
      free_pods
      free_members
      reduced_pods
      reduced_members
      pod_revenue
      host_earned
      venue_earned
      waived_duncit
      waived_platform_fee
      waived_host_commission
      waived_venue_commission
      waived_club_admin
      messages {
        email_sent
        email_failed
        whatsapp_sent
        whatsapp_failed
      }
      monthly {
        month
        pods
        waived
      }
      campaigns {
        offer_id
        name
        state
        discount_pct
        members
        members_used
        adoption_pct
        pods
        waived
      }
      top_members {
        kind
        user_id
        name
        venue_name
        pods
        waived
      }
    }
  }
`;

export const CREATE_COMMISSION_OFFER = gql`
  mutation LoyaltyCreateCommissionOffer($input: CommissionOfferInput!) {
    createCommissionOffer(input: $input) {
      ${OFFER_FIELDS}
    }
  }
`;

export const UPDATE_COMMISSION_OFFER = gql`
  mutation LoyaltyUpdateCommissionOffer($id: ID!, $input: CommissionOfferInput!) {
    updateCommissionOffer(id: $id, input: $input) {
      ${OFFER_FIELDS}
    }
  }
`;

export const SET_COMMISSION_OFFER_STATUS = gql`
  mutation LoyaltySetCommissionOfferStatus($id: ID!, $status: CommissionOfferStatus!) {
    setCommissionOfferStatus(id: $id, status: $status) {
      ${OFFER_FIELDS}
    }
  }
`;

export const DELETE_COMMISSION_OFFER = gql`
  mutation LoyaltyDeleteCommissionOffer($id: ID!) {
    deleteCommissionOffer(id: $id)
  }
`;

export const ADD_COMMISSION_OFFER_MEMBERS = gql`
  mutation LoyaltyAddCommissionOfferMembers($id: ID!, $input: CommissionOfferAddMembersInput!) {
    addCommissionOfferMembers(id: $id, input: $input) {
      matched
      added
      offer {
        ${OFFER_FIELDS}
      }
    }
  }
`;

export const REMOVE_COMMISSION_OFFER_MEMBER = gql`
  mutation LoyaltyRemoveCommissionOfferMember($member_id: ID!) {
    removeCommissionOfferMember(member_id: $member_id)
  }
`;

export const RESEND_COMMISSION_OFFER_MESSAGES = gql`
  mutation LoyaltyResendCommissionOfferMessages($member_id: ID!) {
    resendCommissionOfferMessages(member_id: $member_id)
  }
`;

export const COMMISSION_OFFER_CURRENCY = gql`
  query LoyaltyCommissionOfferCurrency {
    publicFinanceSettings {
      currency_symbol
    }
  }
`;
