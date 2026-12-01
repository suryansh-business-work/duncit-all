import { gql } from '@apollo/client';
import type {
  CrmMatchedUser as GqlCrmMatchedUser,
  WaAiFilter as GqlWaAiFilter,
  WaAiGroupSuggestion as GqlWaAiGroupSuggestion,
  WaBroadcast as GqlWaBroadcast,
  WaBroadcastPreview as GqlWaBroadcastPreview,
  WaBroadcastRecipient as GqlWaBroadcastRecipient,
  WaFacetValue as GqlWaFacetValue,
  WaLeadInsight as GqlWaLeadInsight,
  WaUserLead as GqlWaUserLead,
} from '@duncit/gql-types';
import type { WaFilterFacet, WaLeadFilter } from '@duncit/utils';

/*
  CRM › WhatsApp Leads: the documents and rows only this area reads. Limits, lists, chat and AI
  tagging are in components/wa-shared/waOps.gql.ts.
*/
type Plain<T, Extra extends keyof T = never> = Omit<T, '__typename' | Extra>;

export interface SourceRef {
  jid: string;
  name: string;
  /** For a group: the community it belongs to. */
  community_name?: string | null;
}
interface Sources {
  source_groups: SourceRef[];
  source_communities: SourceRef[];
}

/** One row of the leads table. */
export type LeadRow = Pick<
  GqlWaUserLead,
  | 'id' | 'phone' | 'name' | 'push_name' | 'imported_at' | 'country' | 'city' | 'area' | 'user_type' | 'tags' | 'ai_tags' | 'stage'
  | 'number_status' | 'is_duncit_user' | 'do_not_campaign' | 'opted_out_at' | 'messages_sent' | 'messages_received'
  | 'group_messages' | 'last_message_at' | 'last_message_text' | 'last_received_at'
> &
  Sources;

/** Who a lead is, for the dialogs that only name and number it. */
export type LeadIdentity = Pick<LeadRow, 'id' | 'name' | 'phone'>;

export type DuncitUser = Pick<GqlCrmMatchedUser, 'user_id' | 'full_name' | 'email' | 'phone' | 'profile_photo'>;

/** Everything the lead page shows. */
export type LeadDetail = Plain<GqlWaUserLead, 'duncit_user' | 'source_groups' | 'source_communities'> &
  Sources & { duncit_user: DuncitUser | null };

export type FacetValue = Plain<GqlWaFacetValue>;
export type LeadFacets = Record<WaFilterFacet, FacetValue[]>;
export type AiFilter = Plain<GqlWaAiFilter, 'filter'> & { filter: WaLeadFilter };
export type ListSuggestion = Plain<GqlWaAiGroupSuggestion, 'filter'> & { filter: WaLeadFilter };
export type LeadInsight = Plain<GqlWaLeadInsight>;
export type BroadcastRow = Plain<GqlWaBroadcast>;
export type RecipientRow = Plain<GqlWaBroadcastRecipient>;
export type BroadcastPreview = Plain<GqlWaBroadcastPreview, 'sample'> & { sample: { phone: string; name: string; text: string }[] };

export const WA_LEADS_PAGE = gql`
  query WaUserLeads($input: WaPageInput) {
    waUserLeads(input: $input) {
      total
      items {
        id
        phone
        name
        push_name
        imported_at
        country
        city
        area
        user_type
        tags
        ai_tags
        stage
        number_status
        is_duncit_user
        do_not_campaign
        opted_out_at
        messages_sent
        messages_received
        group_messages
        last_message_at
        last_message_text
        last_received_at
        source_groups {
          jid
          name
          community_name
        }
        source_communities {
          jid
          name
        }
      }
    }
  }
`;

const LEAD_FACTS = gql`
  fragment WaLeadFacts on WaUserLead {
    id
    phone
    name
    push_name
    contact_jid
    source_account
    imported_at
    is_business
    is_my_contact
    is_group_admin
    country
    city
    area
    state
    user_type
    language
    tags
    ai_tags
    ai_summary
    ai_confidence
    ai_tagged_at
    stage
    notes
    list_ids
    do_not_campaign
    do_not_campaign_reason
    do_not_campaign_at
    do_not_campaign_by
    opted_out_at
    number_status
    number_checked_at
    is_duncit_user
    messages_sent
    messages_received
    group_messages
    last_sent_at
    last_received_at
    last_message_at
    last_message_text
    has_replied
    source_groups {
      jid
      name
      community_name
    }
    source_communities {
      jid
      name
    }
    duncit_user {
      user_id
      full_name
      email
      phone
      profile_photo
    }
  }
`;

export const WA_LEAD_DETAIL = gql`
  ${LEAD_FACTS}
  query WaUserLead($id: ID!) {
    waUserLead(id: $id) {
      ...WaLeadFacts
    }
  }
`;

export const WA_EDIT_LEAD = gql`
  ${LEAD_FACTS}
  mutation WaEditLead($id: ID!, $input: WaUpdateUserLeadInput!) {
    waUpdateUserLead(id: $id, input: $input) {
      ...WaLeadFacts
    }
  }
`;

export const WA_CHECK_NUMBER = gql`
  mutation WaCheckNumber($id: ID!) {
    waCheckNumber(id: $id) {
      id
      number_status
      number_checked_at
    }
  }
`;

export const WA_LEAD_INSIGHT = gql`
  mutation WaAiLeadInsight($id: ID!) {
    waAiLeadInsight(id: $id) {
      summary
      intent
      next_step
      suggested_reply
    }
  }
`;

export const WA_EXPORT_LEADS = gql`
  query WaExportLeads($query: WaPageInput) {
    waExportUserLeads(query: $query)
  }
`;

export const WA_COUNT_LEADS = gql`
  query WaCountLeads($query: WaPageInput) {
    waCountLeads(query: $query)
  }
`;

export const WA_LEAD_FACETS = gql`
  query WaLeadFacets {
    waLeadFacets {
      cities {
        value
        label
        count
      }
      areas {
        value
        label
        count
      }
      states {
        value
        label
        count
      }
      countries {
        value
        label
        count
      }
      user_types {
        value
        label
        count
      }
      languages {
        value
        label
        count
      }
      tags {
        value
        label
        count
      }
      groups {
        value
        label
        count
      }
      communities {
        value
        label
        count
      }
      stages {
        value
        label
        count
      }
    }
  }
`;

export const WA_SAVE_LIST = gql`
  mutation WaSaveLeadList($id: ID, $input: WaLeadListInput!) {
    waSaveLeadList(id: $id, input: $input) {
      id
      name
    }
  }
`;

export const WA_DELETE_LIST = gql`
  mutation WaDeleteLeadList($id: ID!) {
    waDeleteLeadList(id: $id)
  }
`;

export const WA_BULK_UPDATE = gql`
  mutation WaBulkUpdateLeads($input: WaBulkLeadUpdateInput!) {
    waBulkUpdateLeads(input: $input)
  }
`;

export const WA_AI_FILTER = gql`
  mutation WaAiFilter($prompt: String!) {
    waAiFilter(prompt: $prompt) {
      explanation
      matches
      filter {
        match
        rules {
          field
          op
          value
          values
        }
        groups {
          match
          rules {
            field
            op
            value
            values
          }
        }
      }
    }
  }
`;

export const WA_SUGGEST_LISTS = gql`
  mutation WaAiSuggestLists {
    waAiSuggestLists {
      name
      description
      leads_count
      filter {
        match
        rules {
          field
          op
          value
          values
        }
        groups {
          match
          rules {
            field
            op
            value
            values
          }
        }
      }
    }
  }
`;

const BROADCAST_FACTS = gql`
  fragment WaBroadcastFacts on WaBroadcast {
    id
    account_id
    account_phone
    name
    status
    pause_reason
    kind
    text
    media_url
    file_name
    total
    sent
    failed
    skipped
    pending
    replied
    created_by_name
    created_at
    started_at
    finished_at
    next_send_at
    days_left
  }
`;

export const WA_BROADCASTS = gql`
  ${BROADCAST_FACTS}
  query WaBroadcasts($input: WaPageInput) {
    waBroadcasts(input: $input) {
      total
      items {
        ...WaBroadcastFacts
      }
    }
  }
`;

export const WA_BROADCAST = gql`
  ${BROADCAST_FACTS}
  query WaBroadcast($id: ID!) {
    waBroadcast(id: $id) {
      ...WaBroadcastFacts
    }
  }
`;

export const WA_BROADCAST_RECIPIENTS = gql`
  query WaBroadcastRecipients($id: ID!, $input: WaPageInput) {
    waBroadcastRecipients(id: $id, input: $input) {
      total
      items {
        id
        lead_id
        phone
        name
        status
        reason
        sent_at
        replied_at
      }
    }
  }
`;

export const WA_SET_BROADCAST_STATUS = gql`
  ${BROADCAST_FACTS}
  mutation WaSetBroadcastStatus($id: ID!, $action: String!) {
    waSetBroadcastStatus(id: $id, action: $action) {
      ...WaBroadcastFacts
    }
  }
`;

export const WA_PREVIEW_BROADCAST = gql`
  query WaPreviewBroadcast($selection: WaSelectionInput!, $text: String, $account_id: ID) {
    waPreviewBroadcast(selection: $selection, text: $text, account_id: $account_id) {
      matched
      eligible
      do_not_campaign
      opted_out
      cooldown
      not_on_whatsapp
      blocked
      first_contacts
      per_day
      days
      warnings
      sample {
        phone
        name
        text
      }
    }
  }
`;

export const WA_CREATE_BROADCAST = gql`
  mutation WaCreateBroadcast($input: WaBroadcastInput!) {
    waCreateBroadcast(input: $input) {
      id
      status
    }
  }
`;
