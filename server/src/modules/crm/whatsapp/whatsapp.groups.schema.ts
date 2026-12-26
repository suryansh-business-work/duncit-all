/**
 * CRM › WhatsApp groups: run a group from a linked Duncit number. Every
 * action happens on WhatsApp at once; a group is named by its JID.
 */
export const waGroupsTypeDefs = /* GraphQL */ `
  input WaCreateGroupInput {
    "WaConnection key of the linked number that creates and owns it."
    account_key: String!
    name: String!
    "Numbers with country code, digits only."
    phones: [String!]!
  }

  input WaGroupMembersInput {
    account_key: String!
    group_jid: String!
    phones: [String!]!
  }

  input WaGroupTextInput {
    account_key: String!
    group_jid: String!
    text: String!
  }

  input WaGroupPictureInput {
    account_key: String!
    group_jid: String!
    "An https address of a PNG, JPEG or WebP image the gateway can fetch, such as a Duncit upload."
    url: String!
  }

  input WaGroupRefInput {
    account_key: String!
    group_jid: String!
  }

  input WaGroupPostInput {
    account_key: String!
    group_jid: String!
    text: String
    "An https picture shown above the words."
    image_url: String
  }

  type WaCreatedGroup {
    group_jid: String!
    name: String!
  }

  "One message of a group as the linked account sees it."
  type WaGroupMessage {
    id: String!
    from_me: Boolean!
    author: String!
    author_name: String!
    text: String!
    kind: String!
    has_media: Boolean!
    sent_at: String
  }

  extend type Query {
    "The latest messages of a group (at most 100), read from the linked account."
    waGroupHistory(input: WaGroupRefInput!, limit: Int): [WaGroupMessage!]!
    "The group's current invite link. Anyone with it can join, so share it with care."
    waGroupInviteLink(input: WaGroupRefInput!): String!
  }

  extend type Mutation {
    "Create a WhatsApp group from a linked number with these people in it."
    waCreateGroup(input: WaCreateGroupInput!): WaCreatedGroup!
    "Add people to a group."
    waAddGroupMembers(input: WaGroupMembersInput!): Boolean!
    "Take people out of a group."
    waRemoveGroupMembers(input: WaGroupMembersInput!): Boolean!
    "Make members group admins."
    waPromoteGroupAdmins(input: WaGroupMembersInput!): Boolean!
    "Take admin away from members."
    waDemoteGroupAdmins(input: WaGroupMembersInput!): Boolean!
    "Rename a group."
    waRenameGroup(input: WaGroupTextInput!): Boolean!
    "Change a group's description."
    waSetGroupDescription(input: WaGroupTextInput!): Boolean!
    "Change a group's or community's picture. The picture is read back afterwards: an error means it did not change."
    waSetGroupPicture(input: WaGroupPictureInput!): Boolean!
    "Reset a group's invite link: the old one stops working. Answers the new link."
    waResetGroupInviteLink(input: WaGroupRefInput!): String!
    "Post into a group from a linked number. Recorded in the WhatsApp communication log."
    waPostToGroup(input: WaGroupPostInput!): WhatsappCommunication
  }
`;
