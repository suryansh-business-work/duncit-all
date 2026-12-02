import { gql, type TypedDocumentNode } from '@apollo/client';
import type { WhatsappActivity, WhatsappCommunication, WhatsappGroupActionRow, WaConnection, WaGroup, WaGroupMessage } from '@duncit/gql-types';

/** Communications › WhatsApp: activity across every provider, groups run from a linked number, and the numbers. */

export type Activity = WhatsappActivity;
export type CommunicationRow = Pick<WhatsappCommunication, 'id' | 'provider' | 'recipient_kind' | 'destination_name' | 'destination' | 'text' | 'source' | 'trigger' | 'initiated_by_name' | 'status' | 'error' | 'created_at'>;
export type GroupActionRow = Pick<WhatsappGroupActionRow, 'id' | 'action' | 'group_name' | 'group_jid' | 'people_count' | 'source' | 'initiated_by_name' | 'ok' | 'error' | 'created_at'>;
export type Account = Pick<WaConnection, 'id' | 'status' | 'phone' | 'name' | 'is_linked' | 'last_error' | 'connected_at'>;
export type GroupRow = Pick<WaGroup, 'id' | 'group_jid' | 'name' | 'community_name' | 'members_count' | 'is_announce' | 'is_admin' | 'description'>;
export type GroupMessage = WaGroupMessage;

const TALLY = 'total sent delivered read failed skipped pending';

export const WHATSAPP_ACTIVITY: TypedDocumentNode<{ whatsappActivity: Activity }, { from?: string | null; to?: string | null }> = gql`
  query CommsWhatsappActivity($from: String, $to: String) {
    whatsappActivity(from: $from, to: $to) {
      from
      to
      totals { ${TALLY} cost }
      by_provider { provider ${TALLY} cost }
      by_channel { provider channel ${TALLY} cost }
      by_recipient { recipient_kind ${TALLY} }
      daily { day openwa aisensy }
      top_failures { reason provider count }
      group_actions { action count failed people }
      top_groups { group_jid group_name messages failed }
      top_senders { name messages }
    }
  }
`;

export const WHATSAPP_COMMUNICATIONS_TABLE = gql`
  query CommsWhatsappCommunications($query: TableQueryInput) {
    whatsappCommunicationsTable(query: $query) {
      rows { id provider recipient_kind destination_name destination text source trigger initiated_by_name status error created_at }
      total
      page
      page_size
    }
  }
`;

export const WHATSAPP_GROUP_ACTIONS_TABLE = gql`
  query CommsWhatsappGroupActions($query: TableQueryInput) {
    whatsappGroupActionsTable(query: $query) {
      rows { id action group_name group_jid people_count source initiated_by_name ok error created_at }
      total
      page
      page_size
    }
  }
`;

export const WA_ACCOUNTS: TypedDocumentNode<{ waAccounts: Account[] }, { refresh?: boolean }> = gql`
  query CommsWaAccounts($refresh: Boolean) {
    waAccounts(refresh: $refresh) { id status phone name is_linked last_error connected_at }
  }
`;

export const WA_GROUPS = gql`
  query CommsWaGroups($input: WaPageInput) {
    waGroups(input: $input) {
      items { id group_jid name community_name members_count is_announce is_admin description }
      total
    }
  }
`;

type Ref = { account_key: string; group_jid: string };
type Mutation<K extends string, R, I> = TypedDocumentNode<Record<K, R>, { input: I }>;

export const WA_GROUP_HISTORY: TypedDocumentNode<{ waGroupHistory: GroupMessage[] }, { input: Ref; limit?: number }> = gql`
  query CommsWaGroupHistory($input: WaGroupRefInput!, $limit: Int) {
    waGroupHistory(input: $input, limit: $limit) { id from_me author author_name text kind has_media sent_at }
  }
`;

export const WA_GROUP_INVITE_LINK: TypedDocumentNode<{ waGroupInviteLink: string }, { input: Ref }> = gql`
  query CommsWaGroupInviteLink($input: WaGroupRefInput!) {
    waGroupInviteLink(input: $input)
  }
`;

export const WA_CREATE_GROUP: Mutation<'waCreateGroup', { group_jid: string; name: string }, { account_key: string; name: string; phones: string[] }> = gql`
  mutation CommsWaCreateGroup($input: WaCreateGroupInput!) {
    waCreateGroup(input: $input) { group_jid name }
  }
`;

export const WA_POST_TO_GROUP: Mutation<'waPostToGroup', { id: string; status: string; error: string } | null, Ref & { text: string; image_url: string }> = gql`
  mutation CommsWaPostToGroup($input: WaGroupPostInput!) {
    waPostToGroup(input: $input) { id status error }
  }
`;

const members = (name: string) => gql`
  mutation CommsWa${name}($input: WaGroupMembersInput!) {
    wa${name}(input: $input)
  }
`;

export const WA_ADD_MEMBERS: Mutation<'waAddGroupMembers', boolean, Ref & { phones: string[] }> = members('AddGroupMembers');
export const WA_REMOVE_MEMBERS: Mutation<'waRemoveGroupMembers', boolean, Ref & { phones: string[] }> = members('RemoveGroupMembers');
export const WA_PROMOTE_ADMINS: Mutation<'waPromoteGroupAdmins', boolean, Ref & { phones: string[] }> = members('PromoteGroupAdmins');
export const WA_DEMOTE_ADMINS: Mutation<'waDemoteGroupAdmins', boolean, Ref & { phones: string[] }> = members('DemoteGroupAdmins');

export const WA_RENAME_GROUP: Mutation<'waRenameGroup', boolean, Ref & { text: string }> = gql`
  mutation CommsWaRenameGroup($input: WaGroupTextInput!) {
    waRenameGroup(input: $input)
  }
`;

export const WA_SET_GROUP_DESCRIPTION: Mutation<'waSetGroupDescription', boolean, Ref & { text: string }> = gql`
  mutation CommsWaSetGroupDescription($input: WaGroupTextInput!) {
    waSetGroupDescription(input: $input)
  }
`;

export const WA_SET_GROUP_PICTURE: Mutation<'waSetGroupPicture', boolean, Ref & { url: string }> = gql`
  mutation CommsWaSetGroupPicture($input: WaGroupPictureInput!) {
    waSetGroupPicture(input: $input)
  }
`;

export const WA_RESET_INVITE: Mutation<'waResetGroupInviteLink', string, Ref> = gql`
  mutation CommsWaResetGroupInviteLink($input: WaGroupRefInput!) {
    waResetGroupInviteLink(input: $input)
  }
`;
