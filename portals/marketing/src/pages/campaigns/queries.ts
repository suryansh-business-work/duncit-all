import { gql } from '@apollo/client';
import type {
  CampaignAudienceKind,
  CampaignChannel,
  CampaignDevice,
  CampaignEventKind,
  CampaignPersonType,
  CampaignRecipientStatus,
  CampaignSkipReason,
  CampaignState,
} from '@duncit/utils';
import type { LeadType } from '../crm-audience-page/types';
import type { AudienceListFilterRow, StoredRuleGroup } from '../target-audience-page/helpers';
import type { AudienceMode } from '../audiences-page/mode';
import type { FoundSource, FoundVia } from '../found-contacts/types';

export type {
  CampaignAudienceKind,
  CampaignChannel,
  CampaignDevice,
  CampaignEventKind,
  CampaignPersonType,
  CampaignRecipientStatus,
  CampaignSkipReason,
  CampaignState,
} from '@duncit/utils';

/** Campaigns of every channel: the documents every page of this area shares. A channel's own are beside its own pages. */

export type CampaignAction = 'EDIT' | 'LAUNCH' | 'PAUSE' | 'RESUME' | 'CANCEL' | 'RETRY' | 'END' | 'DELETE' | 'DUPLICATE';
export type CampaignRecipientFilter =
  | 'ALL'
  | 'PENDING'
  | 'SENT'
  | 'DELIVERED'
  | 'OPENED'
  | 'NOT_OPENED'
  | 'CLICKED'
  | 'NOT_CLICKED'
  | 'REPLIED'
  | 'UNSUBSCRIBED'
  | 'DISMISSED'
  | 'CONVERTED'
  | 'SKIPPED'
  | 'FAILED';

/** When a saved campaign goes out. */
export interface CampaignScheduleInput {
  when: 'DRAFT' | 'NOW' | 'LATER';
  at?: string;
}

/** A typed-in number, which may belong to nobody. */
export interface CampaignContact {
  name: string;
  extension: string;
  number: string;
}

/** Who a campaign goes to, as the API takes it. */
export interface CampaignAudienceInput {
  kind: CampaignAudienceKind;
  list_id?: string;
  exclude_list_ids?: string[];
  /** People taken out by hand, and added by hand, by key. */
  removed?: string[];
  forced?: string[];
  people?: string[];
  numbers?: CampaignContact[];
}

/** Who a saved campaign is set to, as the API answers it. */
export interface CampaignAudienceChoice {
  kind: CampaignAudienceKind;
  list_id: string | null;
  exclude_list_ids: string[];
  removed: string[];
  forced: string[];
}

/** Who a saved list holds: Duncit accounts, or leads worked in the CRM. */
export type AudienceListKind = 'IN_APP' | 'CRM';

/** A saved list, as the audience picker offers it. */
export interface CampaignAudienceList {
  id: string;
  name: string;
  kind: AudienceListKind;
  mode: AudienceMode;
  member_count: number;
}

export interface CampaignSkipCount {
  reason: CampaignSkipReason;
  count: number;
}

/** What a channel makes of an audience, before anything is sent. */
export interface CampaignAudienceCheck {
  list_id: string | null;
  list_name: string;
  list_kind: AudienceListKind | null;
  list_mode: AudienceMode | null;
  total: number;
  reachable: number;
  /** Of them, the people added by hand. */
  forced: number;
  skips: CampaignSkipCount[];
  /** Email and WhatsApp: the people reached on a contact the mapping found, by where it was. */
  found: { source: FoundSource; count: number }[];
  accounts: number;
  no_account: number;
  push: { device: CampaignDevice; count: number }[];
  without_push: number;
  /** Email and WhatsApp: of those reached, who said yes to marketing and who never answered. */
  consented: number;
  without_consent: number;
  /** WhatsApp: how many of the people reached have a name, have none, and get a fallback for something. */
  named: number;
  unnamed: number;
  fallbacks: number;
  /** WhatsApp: how many have each variable, of the people reached and those only an empty variable leaves out. */
  variables: { name: string; count: number }[];
  checked_at: string;
}

/** Which people of an audience are asked for. */
export type CampaignAudiencePart = 'REACHED' | 'LEFT_OUT';

/** One person of an audience, before anything is sent. */
export interface CampaignAudiencePerson {
  id: string;
  /** Empty for somebody who cannot be picked by hand. */
  key: string;
  person_type: CampaignPersonType;
  name: string;
  address: string;
  reason: CampaignSkipReason | null;
  forced: boolean;
  can_force: boolean;
}

export interface CampaignStats {
  total: number;
  reachable: number;
  pending: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  replied: number;
  dismissed: number;
  unsubscribed: number;
  skipped: number;
  failed: number;
  opens: number;
  clicks: number;
  machine_opens: number;
  conversions: number;
  revenue: number;
  cost: number;
  currency: string;
}

export interface CampaignRow {
  id: string;
  channel: CampaignChannel;
  name: string;
  description: string;
  state: CampaignState;
  audience: {
    kind: CampaignAudienceKind;
    list_id: string | null;
    name: string;
    list_kind: AudienceListKind | null;
    list_mode: AudienceMode | null;
  };
  scheduled_at: string | null;
  started_at: string | null;
  sent_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  error: string | null;
  hold_until: string | null;
  hold_reason: string;
  /** Social posts only: how many the network no longer has. */
  deleted_posts: number;
  stats: CampaignStats;
  actions: CampaignAction[];
}

/** The audience as it was when the campaign launched. */
export interface CampaignAudienceSnapshot {
  list_id: string | null;
  name: string;
  kind: AudienceListKind | null;
  mode: AudienceMode | null;
  lead_types: LeadType[];
  search: string;
  filters: AudienceListFilterRow[];
  crm_match: 'ALL' | 'ANY';
  crm_groups: StoredRuleGroup[];
  excluded: { list_id: string; name: string }[];
}

export interface CampaignLink {
  index: number;
  url: string;
  kind: string;
  clicks: number;
  people: number;
  last_at: string | null;
}

export interface CampaignPoint {
  /** An hour or a day in the admin's time zone, as it reads there. */
  at: string;
  opened: number;
  clicked: number;
  delivered: number;
}

export interface CampaignLabelCount {
  label: string;
  count: number;
}

export interface CampaignWhere {
  devices: CampaignLabelCount[];
  systems: CampaignLabelCount[];
  browsers: CampaignLabelCount[];
  countries: CampaignLabelCount[];
  cities: CampaignLabelCount[];
  platforms: CampaignLabelCount[];
}

export interface CampaignHeatCell {
  /** 1 is Sunday. */
  weekday: number;
  hour: number;
  count: number;
}

export interface CampaignDetail {
  campaign: CampaignRow;
  audience: CampaignAudienceSnapshot | null;
  skips: CampaignSkipCount[];
  links: CampaignLink[];
  timeline_unit: string;
  timeline: CampaignPoint[];
  where: CampaignWhere;
  heatmap: CampaignHeatCell[];
}

/** One person a campaign was for. */
export interface CampaignRecipient {
  id: string;
  campaign_id: string;
  person_type: CampaignPersonType;
  person_id: string | null;
  name: string;
  address: string;
  /** Set when the address is one the contact mapping found. */
  found_via: FoundVia | null;
  found_source: FoundSource | null;
  status: CampaignRecipientStatus;
  reason_code: CampaignSkipReason | null;
  reason: string;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  open_count: number;
  clicked_at: string | null;
  click_count: number;
  replied_at: string | null;
  dismissed_at: string | null;
  unsubscribed_at: string | null;
  conversions: number;
  revenue: number;
  cost: number;
  created_at: string;
  /** App campaigns: the devices that took the push. */
  push_devices: CampaignDevice[] | null;
}

/** One thing one person did with a campaign. */
export interface CampaignEvent {
  id: string;
  kind: CampaignEventKind;
  source: string;
  at: string;
  link_index: number | null;
  url: string;
  platform: string;
  device_type: string;
  os: string;
  browser: string;
  country: string;
  region: string;
  city: string;
}

export interface CampaignRecipientDetail {
  recipient: CampaignRecipient;
  events: CampaignEvent[];
}

export const CAMPAIGN_STATS_FIELDS = gql`
  fragment CampaignStatsFields on CampaignStats {
    total
    reachable
    pending
    sent
    delivered
    opened
    clicked
    replied
    dismissed
    unsubscribed
    skipped
    failed
    opens
    clicks
    machine_opens
    conversions
    revenue
    cost
    currency
  }
`;

export const CAMPAIGN_FIELDS = gql`
  fragment CampaignFields on Campaign {
    id
    channel
    name
    description
    state
    audience {
      kind
      list_id
      name
      list_kind
      list_mode
    }
    scheduled_at
    started_at
    sent_at
    ends_at
    created_at
    updated_at
    created_by
    error
    hold_until
    hold_reason
    deleted_posts
    stats {
      ...CampaignStatsFields
    }
    actions
  }
  ${CAMPAIGN_STATS_FIELDS}
`;

const CAMPAIGN_RECIPIENT_FIELDS = gql`
  fragment CampaignRecipientFields on CampaignRecipient {
    id
    campaign_id
    person_type
    person_id
    name
    address
    found_via
    found_source
    status
    reason_code
    reason
    sent_at
    delivered_at
    opened_at
    open_count
    clicked_at
    click_count
    replied_at
    dismissed_at
    unsubscribed_at
    conversions
    revenue
    cost
    created_at
    push_devices
  }
`;

export const CAMPAIGNS_TABLE = gql`
  query CampaignsTable($channels: [CampaignChannel!], $list_id: ID, $query: TableQueryInput, $deleted_only: Boolean) {
    campaignsTable(channels: $channels, list_id: $list_id, query: $query, deleted_only: $deleted_only) {
      total
      rows {
        ...CampaignFields
      }
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const CAMPAIGN_DETAIL = gql`
  query CampaignDetail($channel: CampaignChannel!, $id: ID!) {
    campaignDetail(channel: $channel, id: $id) {
      campaign {
        ...CampaignFields
      }
      audience {
        list_id
        name
        kind
        mode
        lead_types
        search
        filters {
          field
          op
          value
          values
        }
        crm_match
        crm_groups {
          match
          rules {
            field
            op
            value
            values
          }
        }
        excluded {
          list_id
          name
        }
      }
      skips {
        reason
        count
      }
      links {
        index
        url
        kind
        clicks
        people
        last_at
      }
      timeline_unit
      timeline {
        at
        opened
        clicked
        delivered
      }
      where {
        devices {
          label
          count
        }
        systems {
          label
          count
        }
        browsers {
          label
          count
        }
        countries {
          label
          count
        }
        cities {
          label
          count
        }
        platforms {
          label
          count
        }
      }
      heatmap {
        weekday
        hour
        count
      }
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const CAMPAIGN_RECIPIENTS_TABLE = gql`
  query CampaignRecipientsTable($channel: CampaignChannel!, $id: ID!, $which: CampaignRecipientFilter, $query: TableQueryInput) {
    campaignRecipientsTable(channel: $channel, id: $id, which: $which, query: $query) {
      total
      rows {
        ...CampaignRecipientFields
      }
    }
  }
  ${CAMPAIGN_RECIPIENT_FIELDS}
`;

export const CAMPAIGN_RECIPIENT = gql`
  query CampaignRecipient($channel: CampaignChannel!, $id: ID!, $recipient_id: ID!) {
    campaignRecipient(channel: $channel, id: $id, recipient_id: $recipient_id) {
      recipient {
        ...CampaignRecipientFields
      }
      events {
        id
        kind
        source
        at
        link_index
        url
        platform
        device_type
        os
        browser
        country
        region
        city
      }
    }
  }
  ${CAMPAIGN_RECIPIENT_FIELDS}
`;

export const CAMPAIGN_RECIPIENTS_CSV = gql`
  query CampaignRecipientsCsv($channel: CampaignChannel!, $id: ID!, $which: CampaignRecipientFilter) {
    campaignRecipientsCsv(channel: $channel, id: $id, which: $which)
  }
`;

/** Saved lists of both kinds. A seat that may not use leads is not answered the lists of them. */
export const CAMPAIGN_AUDIENCE_LISTS = gql`
  query CampaignAudienceLists {
    audienceLists(kinds: [IN_APP, CRM]) {
      id
      name
      kind
      mode
      member_count
    }
  }
`;

export const CAMPAIGN_AUDIENCE_CHECK = gql`
  query CampaignAudienceCheck(
    $channel: CampaignChannel!
    $audience: CampaignAudienceInput!
    $devices: [CampaignDevice!]
    $template_params: [String!]
    $campaign_id: ID
    $include_unnamed: Boolean
  ) {
    campaignAudienceCheck(
      channel: $channel
      audience: $audience
      devices: $devices
      template_params: $template_params
      campaign_id: $campaign_id
      include_unnamed: $include_unnamed
    ) {
      list_id
      list_name
      list_kind
      list_mode
      total
      reachable
      forced
      skips {
        reason
        count
      }
      found {
        source
        count
      }
      accounts
      no_account
      push {
        device
        count
      }
      without_push
      consented
      without_consent
      named
      unnamed
      fallbacks
      variables {
        name
        count
      }
      checked_at
    }
  }
`;

export const CAMPAIGN_AUDIENCE_PEOPLE = gql`
  query CampaignAudiencePeople(
    $channel: CampaignChannel!
    $audience: CampaignAudienceInput!
    $part: CampaignAudiencePart!
    $devices: [CampaignDevice!]
    $template_params: [String!]
    $campaign_id: ID
    $include_unnamed: Boolean
    $query: TableQueryInput
  ) {
    campaignAudiencePeople(
      channel: $channel
      audience: $audience
      part: $part
      devices: $devices
      template_params: $template_params
      campaign_id: $campaign_id
      include_unnamed: $include_unnamed
      query: $query
    ) {
      rows {
        id
        key
        person_type
        name
        address
        reason
        forced
        can_force
      }
      total
      page
      page_size
    }
  }
`;

export const LAUNCH_CAMPAIGN = gql`
  mutation LaunchCampaign($channel: CampaignChannel!, $id: ID!, $schedule: CampaignScheduleInput!) {
    launchCampaign(channel: $channel, id: $id, schedule: $schedule) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const PAUSE_CAMPAIGN = gql`
  mutation PauseCampaign($channel: CampaignChannel!, $id: ID!) {
    pauseCampaign(channel: $channel, id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const RESUME_CAMPAIGN = gql`
  mutation ResumeCampaign($channel: CampaignChannel!, $id: ID!) {
    resumeCampaign(channel: $channel, id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const CANCEL_CAMPAIGN = gql`
  mutation CancelCampaign($channel: CampaignChannel!, $id: ID!) {
    cancelCampaign(channel: $channel, id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const END_CAMPAIGN = gql`
  mutation EndCampaign($channel: CampaignChannel!, $id: ID!) {
    endCampaign(channel: $channel, id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const RETRY_CAMPAIGN = gql`
  mutation RetryCampaign($channel: CampaignChannel!, $id: ID!) {
    retryCampaign(channel: $channel, id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const DELETE_CAMPAIGN = gql`
  mutation DeleteCampaign($channel: CampaignChannel!, $id: ID!) {
    deleteCampaign(channel: $channel, id: $id)
  }
`;

export const CREATE_AUDIENCE_FROM_CAMPAIGN = gql`
  mutation CreateAudienceFromCampaign($channel: CampaignChannel!, $id: ID!, $which: CampaignRecipientFilter!, $name: String!) {
    createAudienceFromCampaign(channel: $channel, id: $id, which: $which, name: $name) {
      id
      name
    }
  }
`;
