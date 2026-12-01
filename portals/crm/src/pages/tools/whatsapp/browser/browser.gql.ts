import { gql } from '@apollo/client';
import type { CrmMatchedUser, WaCommunity, WaContact, WaContactFacets, WaFacetValue, WaGroup } from '@duncit/gql-types';

/** CRM › Tools › WhatsApp Lead Generator: the extracted people, groups and communities. */

export const WA_CONTACTS = gql`
  query WaContacts($input: WaPageInput) {
    waContacts(input: $input) {
      total
      items {
        id
        phone
        display_name
        push_name
        verified_name
        number_hidden
        country
        groups {
          jid
          name
          community_name
          is_admin
        }
        communities {
          jid
          name
        }
        groups_count
        admin_of
        messages_count
        last_message_at
        last_message_text
        is_business
        is_my_contact
        is_blocked
        is_lead
        is_duncit_user
        accounts
        extracted_at
        duncit_user {
          user_id
          full_name
        }
      }
    }
  }
`;

/** Every fact about one person, for the details drawer. */
export const WA_CONTACT = gql`
  query WaContact($id: ID!) {
    waContact(id: $id) {
      id
      phone
      name
      display_name
      push_name
      short_name
      verified_name
      number_hidden
      country
      source_account
      accounts
      groups {
        jid
        name
        community_name
        is_admin
      }
      communities {
        jid
        name
      }
      admin_of
      messages_count
      last_message_at
      last_message_text
      is_business
      is_my_contact
      is_blocked
      is_lead
      extracted_at
      duncit_user {
        user_id
        full_name
        email
        phone
        profile_photo
      }
    }
  }
`;

/** The lead with a number, for the drawer's link and its composer. */
export const WA_LEAD_OF_PHONE = gql`
  query WaLeadOfPhone($input: WaPageInput) {
    waUserLeads(input: $input) {
      items {
        id
        phone
        opted_out_at
        last_received_at
      }
    }
  }
`;

export const WA_CONTACT_FACETS = gql`
  query WaContactFacets($account: String) {
    waContactFacets(account: $account) {
      accounts {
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
      countries {
        value
        label
        count
      }
    }
  }
`;

export const WA_GROUPS = gql`
  query WaGroups($input: WaPageInput) {
    waGroups(input: $input) {
      total
      items {
        id
        group_jid
        name
        community_name
        members_count
        visible_members
        is_announce
        is_admin
        accounts
        group_created_at
        synced_at
        ai_city
        ai_area
        ai_topic
        ai_tags
        ai_user_type
      }
    }
  }
`;

export const WA_COMMUNITIES = gql`
  query WaCommunities($input: WaPageInput) {
    waCommunities(input: $input) {
      total
      items {
        id
        community_jid
        name
        groups_count
        members_count
        accounts
      }
    }
  }
`;

export const WA_ADD_CONTACTS_TO_LEADS = gql`
  mutation WaAddContactsToLeads($input: WaAddContactsInput!) {
    waAddContactsToLeads(input: $input) {
      added
      already_leads
      skipped_hidden
      skipped_invalid
    }
  }
`;

export const WA_SYNC_GROUP_MEMBERS = gql`
  mutation WaSyncGroupMembers($group_jid: String!) {
    waSyncGroupMembers(group_jid: $group_jid)
  }
`;

export const WA_RESOLVE_HIDDEN_NUMBERS = gql`
  mutation WaResolveHiddenNumbers {
    waResolveHiddenNumbers
  }
`;

export type ContactUser = Pick<CrmMatchedUser, 'user_id' | 'full_name' | 'email' | 'phone' | 'profile_photo'>;
export type ContactRow = Omit<WaContact, '__typename' | 'duncit_user' | 'contact_jid' | 'name' | 'short_name' | 'source_account'> & {
  duncit_user?: Pick<CrmMatchedUser, 'user_id' | 'full_name'> | null;
};
export type ContactDetail = Omit<WaContact, '__typename' | 'duncit_user' | 'contact_jid' | 'groups_count' | 'is_duncit_user'> & {
  duncit_user?: ContactUser | null;
};
export interface LeadOfPhone {
  id: string;
  phone: string;
  opted_out_at?: string | null;
  last_received_at?: string | null;
}
export type GroupRow = Omit<WaGroup, '__typename' | 'community_jid' | 'description'>;
export type CommunityRow = Omit<WaCommunity, '__typename'>;
export type Facet = Omit<WaFacetValue, '__typename'>;
export type ContactFacets = Record<keyof Omit<WaContactFacets, '__typename'>, Facet[]>;

/** A group or community a table is limited to. */
export interface WaRef {
  jid: string;
  name: string;
}
