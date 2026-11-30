export const campaignAppTypeDefs = /* GraphQL */ `
  enum AppCampaignChannel {
    "A push and a row in the inbox."
    NOTIFICATION
    "The picture shown over the app when it opens."
    POPUP
    "A slide of the Duncit status on the home screen."
    STATUS
  }

  "What a member did with an app campaign, as their app reports it."
  enum AppCampaignEventKind {
    "It was drawn on their screen."
    VIEWED
    "They followed its link, or tapped its push."
    CLICKED
    "They closed it."
    DISMISSED
  }

  type AppCampaignNotification {
    title: String!
    body: String!
    image_url: String!
    link_url: String!
    "In the inbox only, with no push."
    silent: Boolean!
  }

  type AppCampaignPopup {
    image_url: String!
    cta_label: String!
    cta_url: String!
    close_button_enabled: Boolean!
  }

  type AppCampaignStatus {
    media_url: String!
    media_type: CategoryMediaType!
    caption: String!
    link_url: String!
  }

  "What an app campaign says and to which devices: only its own channel's part is set."
  type AppCampaignContent {
    channel: AppCampaignChannel!
    devices: [CampaignDevice!]!
    notification: AppCampaignNotification
    popup: AppCampaignPopup
    status: AppCampaignStatus
    "When a popup or a status stops being shown."
    ends_at: String
    "Shown until somebody ends it."
    open_ended: Boolean!
    ignore_quiet: Boolean!
    audience: CampaignAudienceChoice!
    "What the apps read, once it has gone out."
    notification_id: ID
    popup_id: ID
    status_id: ID
    "Devices that took the push, and that refused it."
    push_delivered: Int!
    push_failed: Int!
  }

  input AppCampaignNotificationInput {
    title: String
    body: String
    image_url: String
    "An app path such as /earn, or a web address."
    link_url: String
    "In the inbox only, with no push."
    silent: Boolean
  }

  input AppCampaignPopupInput {
    image_url: String
    "With cta_url, or neither."
    cta_label: String
    "An app path such as /earn, or a web address."
    cta_url: String
    "Draw the close button. Tapping outside the picture always closes it."
    close_button_enabled: Boolean
  }

  input AppCampaignStatusInput {
    media_url: String
    media_type: CategoryMediaType
    caption: String
    "An app path such as /pod-ideas, or an https address."
    link_url: String
  }

  input AppCampaignInput {
    "Set to change a saved campaign that has not started."
    id: ID
    channel: AppCampaignChannel!
    name: String!
    description: String
    "LIST or ALL_USERS. Only the people in it with a Duncit account are reached."
    audience: CampaignAudienceInput!
    "The devices it is for; the settings' own when none is given."
    devices: [CampaignDevice!]
    "For NOTIFICATION."
    notification: AppCampaignNotificationInput
    "For POPUP."
    popup: AppCampaignPopupInput
    "For STATUS."
    status: AppCampaignStatusInput
    "A popup or a status: an ISO time to stop showing it. Left out, it is shown for the settings' number of days."
    ends_at: String
    "A popup or a status: show it until somebody ends it. ends_at is then ignored."
    open_ended: Boolean
    "Push inside quiet hours too."
    ignore_quiet: Boolean
    schedule: CampaignScheduleInput!
  }

  input AppCampaignEventInput {
    channel: AppCampaignChannel!
    campaign_id: ID!
    kind: AppCampaignEventKind!
    "For CLICKED: the link that was followed, which has to be the campaign's. Left out, it is the campaign's own link."
    url: String
  }

  extend type CampaignDetail {
    "Set for a notification, a popup or a status."
    app: AppCampaignContent
  }

  extend type CampaignRecipient {
    "App campaigns: the devices that took the push."
    push_devices: [CampaignDevice!]
  }

  extend type Mutation {
    "Save a notification, popup or status campaign, and start it now, schedule it or keep it as a draft. It reaches only people with a Duncit account, on the devices chosen."
    saveAppCampaign(input: AppCampaignInput!): Campaign!
    "Send a notification to the caller's own account and devices only, to see it first. Nothing is tracked and no campaign is started."
    sendAppCampaignTest(input: AppCampaignNotificationInput!): Boolean!
    "Report what the signed-in member did with an app campaign they were sent. Writes only their own row; false when the campaign or the link is not theirs."
    recordAppCampaignEvent(input: AppCampaignEventInput!): Boolean!
  }
`;
