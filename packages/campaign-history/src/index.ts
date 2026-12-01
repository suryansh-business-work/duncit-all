/**
 * @duncit/campaign-history — marketing campaigns on a person's page.
 *
 * `CampaignHistory` is the whole screen (Admin › user details, CRM › lead pages): give it the
 * console's own documents and who they are about. The parts under it take plain data, so the
 * Marketing console shows one recipient of a campaign with the same facts, words and timeline.
 */
export { CampaignHistory } from './CampaignHistory';
export { CampaignHistoryView, type CampaignHistoryState, type CampaignHistoryViewProps } from './CampaignHistoryView';
export { CampaignList, type CampaignListProps } from './CampaignList';
export { CampaignRow } from './CampaignRow';
export { CampaignRowStory } from './CampaignRowStory';
export { CampaignSummaryStrip } from './CampaignSummaryStrip';
export { ChannelFilter } from './ChannelFilter';
export { CampaignAbout } from './details/CampaignAbout';
export { CampaignClickedLinks } from './details/CampaignClickedLinks';
export { CampaignEventTimeline } from './details/CampaignEventTimeline';
export { CampaignLink } from './details/CampaignLink';
export { CampaignRecipientFacts } from './details/CampaignRecipientFacts';
export { CampaignRecipientNotice } from './details/CampaignRecipientNotice';
export { CampaignStory } from './details/CampaignStory';
export { ChannelIcon } from './parts/ChannelIcon';
export { OutcomeChip, RecipientStatusChip, StateChip } from './parts/chips';
export { DetailSection } from './parts/DetailSection';
export { EventIcon } from './parts/EventIcon';
export {
  CAMPAIGN_EVENT_FIELDS,
  CAMPAIGN_RECIPIENT_FIELDS,
  PERSON_CAMPAIGN_PAGE_FIELDS,
  PERSON_CAMPAIGN_SUMMARY_FIELDS,
  type CampaignHistorySource,
} from './source';
export type {
  CampaignEventFields,
  CampaignFields,
  CampaignRecipientFields,
  PersonCampaign,
  PersonCampaignPage,
  PersonCampaignSummary,
} from './types';
export { CAMPAIGN_PAGE_SIZE, useCampaignHistory } from './useCampaignHistory';
export { useCampaignWords, useSkipReasonText } from './words';
