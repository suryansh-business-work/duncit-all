import { gql } from '@/generated/graphql';

/**
 * CRM › Tools › WhatsApp Groups — the same fields the portal page
 * (@duncit/whatsapp-groups) calls: a linked number's groups, a new group, and
 * every change to one. The server checks the role and each value again.
 */

export const CrmAppWaAdminGroupsDocument = gql(`
  query CrmAppWaAdminGroups($input: WaPageInput) {
    waGroups(input: $input) {
      items { id group_jid name community_name members_count is_announce is_admin description }
      total
    }
  }
`);

export const CrmAppWaGroupHistoryDocument = gql(`
  query CrmAppWaGroupHistory($input: WaGroupRefInput!, $limit: Int) {
    waGroupHistory(input: $input, limit: $limit) { id from_me author author_name text kind has_media sent_at }
  }
`);

export const CrmAppWaGroupInviteLinkDocument = gql(`
  query CrmAppWaGroupInviteLink($input: WaGroupRefInput!) {
    waGroupInviteLink(input: $input)
  }
`);

export const CrmAppWaCreateGroupDocument = gql(`
  mutation CrmAppWaCreateGroup($input: WaCreateGroupInput!) {
    waCreateGroup(input: $input) { group_jid name }
  }
`);

export const CrmAppWaPostToGroupDocument = gql(`
  mutation CrmAppWaPostToGroup($input: WaGroupPostInput!) {
    waPostToGroup(input: $input) { id status error }
  }
`);

export const CrmAppWaAddGroupMembersDocument = gql(`
  mutation CrmAppWaAddGroupMembers($input: WaGroupMembersInput!) {
    waAddGroupMembers(input: $input)
  }
`);

export const CrmAppWaRemoveGroupMembersDocument = gql(`
  mutation CrmAppWaRemoveGroupMembers($input: WaGroupMembersInput!) {
    waRemoveGroupMembers(input: $input)
  }
`);

export const CrmAppWaPromoteGroupAdminsDocument = gql(`
  mutation CrmAppWaPromoteGroupAdmins($input: WaGroupMembersInput!) {
    waPromoteGroupAdmins(input: $input)
  }
`);

export const CrmAppWaDemoteGroupAdminsDocument = gql(`
  mutation CrmAppWaDemoteGroupAdmins($input: WaGroupMembersInput!) {
    waDemoteGroupAdmins(input: $input)
  }
`);

export const CrmAppWaRenameGroupDocument = gql(`
  mutation CrmAppWaRenameGroup($input: WaGroupTextInput!) {
    waRenameGroup(input: $input)
  }
`);

export const CrmAppWaSetGroupDescriptionDocument = gql(`
  mutation CrmAppWaSetGroupDescription($input: WaGroupTextInput!) {
    waSetGroupDescription(input: $input)
  }
`);

export const CrmAppWaSetGroupPictureDocument = gql(`
  mutation CrmAppWaSetGroupPicture($input: WaGroupPictureInput!) {
    waSetGroupPicture(input: $input)
  }
`);

export const CrmAppWaResetGroupInviteLinkDocument = gql(`
  mutation CrmAppWaResetGroupInviteLink($input: WaGroupRefInput!) {
    waResetGroupInviteLink(input: $input)
  }
`);
