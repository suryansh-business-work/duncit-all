import { gql, type TypedDocumentNode } from '@apollo/client';
import type { WaConnection, WaGroup, WaGroupMessage } from '@duncit/gql-types';

/** Running WhatsApp groups from a linked Duncit number: the numbers, their groups, and every change to one. */

export type Account = Pick<WaConnection, 'id' | 'status' | 'phone' | 'name'>;
export type GroupRow = Pick<WaGroup, 'id' | 'group_jid' | 'name' | 'community_name' | 'members_count' | 'is_announce' | 'is_admin' | 'description'>;
export type GroupMessage = WaGroupMessage;

export const WA_GROUP_ACCOUNTS: TypedDocumentNode<{ waAccounts: Account[] }, Record<string, never>> = gql`
  query WaGroupsAccounts {
    waAccounts { id status phone name }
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

// Spelled out, not built from a name: codegen and the CRM parity audit read each field.
export const WA_ADD_MEMBERS: Mutation<'waAddGroupMembers', boolean, Ref & { phones: string[] }> = gql`
  mutation CommsWaAddGroupMembers($input: WaGroupMembersInput!) {
    waAddGroupMembers(input: $input)
  }
`;

export const WA_REMOVE_MEMBERS: Mutation<'waRemoveGroupMembers', boolean, Ref & { phones: string[] }> = gql`
  mutation CommsWaRemoveGroupMembers($input: WaGroupMembersInput!) {
    waRemoveGroupMembers(input: $input)
  }
`;

export const WA_PROMOTE_ADMINS: Mutation<'waPromoteGroupAdmins', boolean, Ref & { phones: string[] }> = gql`
  mutation CommsWaPromoteGroupAdmins($input: WaGroupMembersInput!) {
    waPromoteGroupAdmins(input: $input)
  }
`;

export const WA_DEMOTE_ADMINS: Mutation<'waDemoteGroupAdmins', boolean, Ref & { phones: string[] }> = gql`
  mutation CommsWaDemoteGroupAdmins($input: WaGroupMembersInput!) {
    waDemoteGroupAdmins(input: $input)
  }
`;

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
