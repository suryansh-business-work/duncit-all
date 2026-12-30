import { AUDIENCE_PEOPLE_TABLE } from '@modules/crm/marketing/campaigns/campaignAudiencePeople';
import { CAMPAIGN_LIMITS as LIMITS, SETTING_RANGES } from '@modules/crm/marketing/campaigns/campaign.limits';
import { CAMPAIGN_TABLE } from '@modules/crm/marketing/campaigns/campaignStore';
import { EMAIL_RECIPIENTS_TABLE } from '@modules/crm/marketing/campaigns/email/email.store';
import { WHATSAPP_RECIPIENTS_TABLE } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.store';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { tableText } from './table-text';

/** Marketing › Campaigns: what every channel shares, and email. */

export const CAMPAIGN_ID = "The campaign's id, from marketing_campaigns_table (with its channel).";
export const CHANNEL = 'The channel it is on, as marketing_campaigns_table gives it.';
const CHANNELS = 'Only these channels; leave it out for every channel the person works with.';
const RECIPIENT_ID = "The person's row in the campaign: its id from marketing_campaign_recipients_table, not a user id.";
const ONLY_PAGES = 'Only page and page_size are used, 1 to 100 rows a page.';
const iso = (what: string) => `${what}, as an ISO instant with its offset (2026-12-01T10:00:00+05:30).`;

/** Who a campaign goes to, as every save and check takes it. */
export const audienceArgs = (path: string, what: string): Record<string, string | ArgDoc> => ({
  [path]: what,
  [`${path}.exclude_list_ids`]: { text: `Saved audiences whose people are left out, at most ${LIMITS.excludedLists}. Ids from marketing_audience_lists_table.` },
  [`${path}.removed`]: {
    text: `People the user took out of this audience, at most ${LIMITS.byHand}: their keys from marketing_campaign_audience_people. Only people the user named. A save keeps exactly the keys it is given, so send the ones already there again.`,
  },
  [`${path}.forced`]: {
    text: `People the user wants added over the reason that left them out, at most ${LIMITS.byHand}: their keys from marketing_campaign_audience_people, where can_force is true. Tell the user first that nothing says it gets to them, and add somebody only on a yes. Whoever asked not to be contacted stays left out whatever is sent here. A save keeps exactly the keys it is given.`,
  },
  [`${path}.list_id`]: 'For LIST: the id of a saved audience, from marketing_audience_lists_table. Ask the user which; never pick one for them.',
  [`${path}.numbers[].name`]: "The person's name.",
  [`${path}.numbers[].extension`]: 'The country code, digits only: 91 for India.',
  [`${path}.numbers[].number`]: 'The number without its country code, digits only.',
});

/** When a saved campaign goes out. */
export const scheduleArgs = (path: string): Record<string, string | ArgDoc> => ({
  [path]: 'When it goes out. Use DRAFT until the user has seen the audience check and said yes: NOW starts at once and LATER books it.',
  [`${path}.at`]: iso('For LATER: a time still to come'),
});

export const nameArgs: Record<string, string | ArgDoc> = {
  'input.id': 'Set only to change a saved campaign that has not started: its id from marketing_campaigns_table.',
  'input.name': {
    text: `What the team calls it. ${LIMITS.nameMin} to ${LIMITS.nameMax} characters. Nobody who gets it sees it.`,
    minLength: LIMITS.nameMin,
    maxLength: LIMITS.nameMax,
  },
  'input.description': { text: `What it is for, for the team. At most ${LIMITS.descriptionMax} characters.`, maxLength: LIMITS.descriptionMax },
};

const EMAIL_WORDS: Record<string, string | ArgDoc> = {
  'input.subject': { text: `The subject, at least ${LIMITS.subjectMin} characters to be sent. May use the variables of marketing_email_campaign_variables.`, maxLength: LIMITS.subjectMax },
  'input.preheader': { text: 'What a mail app shows after the subject.', maxLength: LIMITS.preheaderMax },
  'input.reply_to': "Where replies go; '' for the address in Campaign Settings.",
  'input.body': {
    text: 'The whole email in the way body_mode says. Every link in it is tracked by itself, and the footer with the unsubscribe link is added: write neither a tracking link nor an unsubscribe link.',
    maxLength: LIMITS.emailBodyMax,
  },
};

const lead: Record<string, string> = {
  lead_type: 'Which kind of CRM lead.',
  lead_id: "The lead's id in the CRM.",
};

const range = (field: keyof typeof SETTING_RANGES, text: string): ArgDoc => {
  const [minimum, maximum] = SETTING_RANGES[field];
  return { text, minimum, maximum };
};

export const CAMPAIGN_DOCS: FieldDocs = {
  'QUERY:campaignAudienceCheck': {
    summary:
      'Marketing: before anything is sent, how many of an audience one channel reaches (has an email, is on WhatsApp, has a Duncit account on the chosen devices), how many it leaves out and why. For email and WhatsApp also how many of those it reaches said yes to marketing (consented) and how many never answered (without_consent). The send is made from the same plan. Show it to the user before launching. A list whose name says Do Not Send is refused.',
    args: {
      channel: 'EMAIL, WHATSAPP, NOTIFICATION, POPUP or STATUS. A social post has no audience to check.',
      ...audienceArgs('audience', 'Who it would go to.'),
      devices: 'NOTIFICATION, POPUP and STATUS: the devices it is for. Leave it out for all three.',
      'template_params': "WHATSAPP: the template's values in order, so people with an empty variable are named. One with a fallback, as {{first_name|there}}, leaves nobody out; fallbacks counts who gets one.",
      include_unnamed: 'WHATSAPP: whether people with no name on record get it too, as the campaign will be saved. named and unnamed say how many of the people reached have a name and have none; variables says how many have each variable.',
      campaign_id: 'A saved campaign being changed: its own earlier messages are not counted against its people.',
    },
  },
  'QUERY:campaignAudiencePeople': {
    summary:
      "Marketing: the people behind marketing_campaign_audience_check, a page at a time, before anything is sent: whoever the channel reaches, or whoever it leaves out and why. A lead's address is masked unless the person may read the CRM. Nothing is changed or sent.",
    args: {
      channel: 'EMAIL, WHATSAPP, NOTIFICATION, POPUP or STATUS.',
      ...audienceArgs('audience', 'The audience, exactly as it was checked.'),
      part: 'REACHED for whoever gets it, LEFT_OUT for whoever does not. key is what removed and forced of an audience name a person by; can_force says whether they may be added over the reason they are left out.',
      devices: 'NOTIFICATION, POPUP and STATUS: as it was checked.',
      template_params: 'WHATSAPP: as it was checked.',
      include_unnamed: 'WHATSAPP: as it was checked.',
      campaign_id: 'As it was checked.',
      query: tableText(AUDIENCE_PEOPLE_TABLE, 'the name, and the address for a person who may read it'),
    },
  },
  'QUERY:campaignsTable': {
    summary: 'Marketing: campaigns of every channel (email, WhatsApp, app, social) with their state, audience, figures and what can be done with each (actions).',
    args: {
      channels: CHANNELS,
      list_id: 'Only the campaigns sent to this saved audience.',
      deleted_only: 'True for only the social campaigns with a post deleted on its network that nobody has marked as seen yet.',
      query: tableText(CAMPAIGN_TABLE, 'the name, the description and the audience'),
    },
  },
  'QUERY:campaignDetail': {
    summary: 'Marketing: one campaign in full: its audience as it was with its filters, why people were left out, every link with its clicks, when and on what it was opened, and its content.',
    args: { channel: CHANNEL, id: CAMPAIGN_ID },
  },
  'QUERY:campaignRecipientsTable': {
    summary: "Marketing: the people a campaign was for, a page at a time: sent, left out and why, opened, clicked, left, booked. A lead's address is masked unless the person may read the CRM. A social post has none.",
    args: {
      channel: CHANNEL,
      id: CAMPAIGN_ID,
      which: 'Which of them. Default ALL.',
      query: `On email: ${tableText(EMAIL_RECIPIENTS_TABLE, 'the name and the address')} On WhatsApp: ${tableText(WHATSAPP_RECIPIENTS_TABLE, 'the name, the number and the reason')}`,
    },
  },
  'QUERY:campaignRecipient': {
    summary: 'Marketing: one person of a campaign, with every open, click and reply of theirs, when and on what device.',
    args: { channel: CHANNEL, id: CAMPAIGN_ID, recipient_id: RECIPIENT_ID },
  },
  'QUERY:campaignDashboard': {
    summary: 'Marketing: what campaigns did in a window against the same length of time before it, by channel, with the best ones, what is coming, what is going out and what needs somebody.',
    args: {
      from: iso(`The start of the window, at most ${LIMITS.dashboardDays} days before its end`),
      to: iso('Its end'),
      channels: CHANNELS,
    },
  },
  'QUERY:previewEmailCampaign': {
    summary: 'Marketing: an email as one person would read it, with the variables it uses and any that nothing fills. Nothing is saved or sent.',
    args: { input: 'What would be sent.', ...EMAIL_WORDS },
  },
  'QUERY:userCampaigns': {
    summary: 'Every campaign one Duncit account was part of, on every channel, newest first, with what they did with each.',
    args: { user_id: "The account's id.", channels: CHANNELS, query: ONLY_PAGES },
  },
  'QUERY:userCampaignSummary': { args: { user_id: "The account's id." } },
  'QUERY:userCampaignEvents': { args: { user_id: "The account's id.", recipient_id: 'The id of its row in user_campaigns.' } },
  'QUERY:leadCampaigns': {
    summary: 'Every campaign one CRM lead was part of, on every channel, newest first, with what they did with each.',
    args: { ...lead, channels: CHANNELS, query: ONLY_PAGES },
  },
  'QUERY:leadCampaignSummary': { args: lead },
  'QUERY:leadCampaignEvents': { args: { ...lead, recipient_id: 'The id of its row in lead_campaigns.' } },

  'MUTATION:saveEmailCampaign': {
    summary: 'Marketing: save an email campaign. With schedule DRAFT nothing is sent; NOW starts it and LATER books it, so only on a yes.',
    args: {
      input: 'The whole campaign. One left out is not kept from before.',
      ...nameArgs,
      ...audienceArgs('input.audience', 'LIST, ALL_USERS or SUBSCRIBERS, and who is left out. Check it first with marketing_campaign_audience_check.'),
      ...EMAIL_WORDS,
      'input.body_mode': 'How body is written. MJML when left out.',
      'input.ignore_quiet': 'Send inside the quiet hours of Campaign Settings too. Only when the user asks for it.',
      ...scheduleArgs('input.schedule'),
    },
  },
  'MUTATION:sendEmailCampaignTest': {
    summary: 'Marketing: send an email to a few addresses to look at it first. It is a real email, nothing is tracked and the campaign is not started.',
    args: { input: 'What would be sent.', ...EMAIL_WORDS, to: `The addresses the user gave, at most ${LIMITS.testAddresses}; the ones in Campaign Settings when left out.` },
  },
  'MUTATION:launchCampaign': {
    summary: 'Marketing: start a saved campaign now, or book it. It then writes to real people (or publishes as the brand): show the user the audience check, and for WhatsApp the estimate and the wallet, and wait for a yes. Refused for a list whose name says Do Not Send: never rename it or copy its people to get round that, unless the user says they have agreed to be contacted.',
    args: { channel: CHANNEL, id: CAMPAIGN_ID, ...scheduleArgs('schedule') },
  },
  'MUTATION:pauseCampaign': { summary: 'Marketing: stop a campaign that is going out, after the message on its way. It can be resumed.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:resumeCampaign': { summary: 'Marketing: carry on with a paused campaign: whoever is left is written to.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:cancelCampaign': { summary: 'Marketing: call a campaign off for good. Whoever has not been reached never is; it cannot be resumed.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:endCampaign': { summary: 'Marketing: stop showing a popup or a status that is live.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:retryCampaign': { summary: 'Marketing: try the people a finished campaign failed to reach again. Nobody is written to twice.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:deleteCampaign': { summary: 'Marketing: delete a draft, or a campaign that reached nobody. One that reached somebody is kept.', args: { channel: CHANNEL, id: CAMPAIGN_ID } },
  'MUTATION:createAudienceFromCampaign': {
    summary: "Marketing: save a fixed audience out of a campaign's people, such as everybody who clicked or did not open it. Nothing is sent.",
    args: {
      channel: CHANNEL,
      id: CAMPAIGN_ID,
      which: 'Which of its people.',
      name: { text: `What to call the audience, at least ${LIMITS.audienceNameMin} characters.`, minLength: LIMITS.audienceNameMin },
    },
  },
  'MUTATION:updateCampaignSettings': {
    summary: 'Marketing: change how every campaign runs from now on. Read marketing_campaign_settings first, change only what the user asked for and show them the change.',
    args: {
      input: 'Only the settings to change: one left out keeps its value.',
      'input.quiet_enabled': 'Hold marketing messages between quiet_from and quiet_to.',
      'input.quiet_from': "When quiet hours start, as 21:00 in the admin's time zone.",
      'input.quiet_to': 'When they end, as 09:00.',
      'input.require_consent': 'Send email and WhatsApp campaigns only to people with a yes to marketing on record; everyone else is left out.',
      'input.attribution_days': range('attribution_days', 'How many days after a click a booking, payment or sign-up still counts as the campaign’s.'),
      'input.utm_enabled': 'Tag links to Duncit pages with utm_source, utm_medium and utm_campaign.',
      'input.email_per_minute': range('email_per_minute', 'Emails a minute, over every email campaign together.'),
      'input.email_cap_count': range('email_cap_count', 'At most this many campaign emails per address in email_cap_days; 0 is no limit.'),
      'input.email_cap_days': range('email_cap_days', 'The days email_cap_count is counted over.'),
      'input.email_reply_to': "Where replies to campaign emails go; '' for the mailbox they are sent from.",
      'input.email_test_to': `Where a test email goes when no address is given, at most ${LIMITS.testAddresses}.`,
      'input.whatsapp_per_minute': range('whatsapp_per_minute', 'WhatsApp messages a minute, over every WhatsApp campaign together.'),
      'input.whatsapp_block_low_wallet': 'Refuse to start, and pause, a WhatsApp campaign the AiSensy wallet cannot pay for.',
      'input.whatsapp_low_wallet': range('whatsapp_low_wallet', 'Warn when the wallet is at or below this; 0 is no warning.'),
      'input.app_per_minute': range('app_per_minute', 'App notifications a minute, over every one together.'),
      'input.app_devices': 'The devices an app campaign is for unless it says otherwise; at least one.',
      'input.popup_days': range('popup_days', 'How many days a popup or a status is shown unless the campaign says otherwise.'),
      'input.social_sync_hours': range('social_sync_hours', "Hours between reads of a post's figures from its network."),
      'input.social_insight_days': range('social_insight_days', "How many days after publishing a post's figures keep being read."),
    },
  },
};
