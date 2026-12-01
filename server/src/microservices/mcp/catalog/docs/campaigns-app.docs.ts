import { APP_LIMITS as LIMITS } from '@modules/crm/marketing/campaigns/campaign.limits';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { audienceArgs, nameArgs, scheduleArgs } from './campaigns.docs';

/** Marketing › Campaigns › App: notifications, popups and the Duncit status. */

const media = (what: string): ArgDoc => ({ text: `${what}: the address of a file in the Duncit media store, never one from another site.`, maxLength: LIMITS.urlMax });
const LINK = 'Where a tap goes: an app path such as /earn, or a web address. It is tracked by itself.';

export const CAMPAIGN_APP_DOCS: FieldDocs = {
  'MUTATION:saveAppCampaign': {
    summary:
      'Marketing: save a notification, popup or status campaign. It reaches only people with a Duncit account, on the devices chosen. With schedule DRAFT nothing is shown or sent; NOW starts it and LATER books it, so only on a yes.',
    args: {
      input: 'The whole campaign. One left out is not kept from before.',
      ...nameArgs,
      'input.channel': 'NOTIFICATION, POPUP or STATUS. It cannot be changed later.',
      ...audienceArgs('input.audience', 'LIST or ALL_USERS, and who is left out. Check it first with marketing_campaign_audience_check: people with no account are never touched.'),
      'input.devices': 'WEB (mWeb), ANDROID, IOS: the ones the user chose. The devices of Campaign Settings when left out.',
      'input.notification': 'For NOTIFICATION, and only then.',
      'input.notification.title': { text: `The title people read. At least ${LIMITS.titleMin} characters to be sent.`, maxLength: LIMITS.titleMax },
      'input.notification.body': { text: `The message under it. At least ${LIMITS.bodyMin} characters to be sent.`, maxLength: LIMITS.bodyMax },
      'input.notification.image_url': media('A picture, or nothing'),
      'input.notification.link_url': { text: LINK, maxLength: LIMITS.urlMax },
      'input.popup': 'For POPUP, and only then.',
      'input.popup.image_url': media('The picture that covers the screen'),
      'input.popup.cta_label': { text: 'What its button says. With cta_url, or neither.', maxLength: LIMITS.ctaLabelMax },
      'input.popup.cta_url': { text: LINK, maxLength: LIMITS.ctaUrlMax },
      'input.status': 'For STATUS, and only then.',
      'input.status.media_url': media('The picture or video of the slide'),
      'input.status.media_type': 'What media_url is.',
      'input.status.caption': { text: 'The words on the slide.', maxLength: LIMITS.captionMax },
      'input.status.link_url': { text: LINK, maxLength: LIMITS.urlMax },
      'input.ends_at': 'For a popup or a status: when it stops being shown, as an ISO instant with its offset, after it starts. Left out, it is shown for the days Campaign Settings says.',
      'input.ignore_quiet': 'Push inside the quiet hours of Campaign Settings too. Only when the user asks for it.',
      ...scheduleArgs('input.schedule'),
    },
  },
  'MUTATION:sendAppCampaignTest': {
    summary: "Marketing: push a notification to the signed-in person's own devices only, to look at it first. Nobody else gets it, nothing is tracked.",
    args: {
      input: 'What would be pushed.',
      'input.title': { text: `The title, at least ${LIMITS.titleMin} characters.`, minLength: LIMITS.titleMin, maxLength: LIMITS.titleMax },
      'input.body': { text: `The message under it, at least ${LIMITS.bodyMin} characters.`, minLength: LIMITS.bodyMin, maxLength: LIMITS.bodyMax },
      'input.image_url': media('A picture, or nothing'),
      'input.link_url': { text: LINK, maxLength: LIMITS.urlMax },
    },
  },
};
