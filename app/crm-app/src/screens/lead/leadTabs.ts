import type { ComponentType } from 'react';
import type { Translator } from '@duncit/i18n';
import { crmSocialCount } from '@duncit/utils';

import type { LeadKind } from '@/features/leads/leadKinds';
import type { Lead } from '@/features/leads/useLead';
import { LeadReminders } from './LeadReminders';
import { AskAiTab } from './tabs/AskAiTab';
import { CampaignsTab } from './tabs/CampaignsTab';
import { ChatsTab } from './tabs/ChatsTab';
import { CommsTab } from './tabs/CommsTab';
import { ExternalSurveysTab } from './tabs/ExternalSurveysTab';
import { LeadCommercialTab } from './tabs/LeadCommercialTab';
import { LeadContactsTab } from './tabs/LeadContactsTab';
import { LeadCustomFieldsTab } from './tabs/LeadCustomFieldsTab';
import { LeadLinkedHostsTab } from './tabs/LeadLinkedHostsTab';
import { LeadPlansTab } from './tabs/LeadPlansTab';
import { LeadQualityTab } from './tabs/LeadQualityTab';
import { LeadServicesTab } from './tabs/LeadServicesTab';
import { LeadSocialTab } from './tabs/LeadSocialTab';
import { LeadVerificationTab } from './tabs/LeadVerificationTab';
import { ManualLogsTab } from './tabs/ManualLogsTab';
import { MediaTab } from './tabs/MediaTab';
import { MeetingsTab } from './tabs/MeetingsTab';
import { NearbyTab } from './tabs/NearbyTab';
import { StrategicNetworkTab } from './tabs/StrategicNetworkTab';
import { SurveyTab } from './tabs/SurveyTab';
import { WebsitePagesTab } from './tabs/WebsitePagesTab';
import type { LeadTabProps } from './tabs/parts/tabTypes';

/** Every tab a lead page can have; Overview is drawn by the page itself. */
export type LeadPaneKey =
  | 'quality'
  | 'nearby'
  | 'strategic-network'
  | 'contacts'
  | 'commercial'
  | 'plans'
  | 'social'
  | 'services'
  | 'media'
  | 'verification'
  | 'external-surveys'
  | 'survey'
  | 'website'
  | 'reminders'
  | 'linked-hosts'
  | 'custom-fields'
  | 'manual-logs'
  | 'campaigns'
  | 'communications'
  | 'meetings'
  | 'chats'
  | 'ask-ai';
export type LeadTabKey = 'overview' | LeadPaneKey;

const PROSPECT_TABS: readonly LeadTabKey[] = [
  'overview',
  'quality',
  'nearby',
  'contacts',
  'social',
  'services',
  'media',
  'verification',
  'external-surveys',
  'custom-fields',
  'reminders',
  'manual-logs',
  'campaigns',
  'communications',
  'meetings',
  'chats',
  'ask-ai',
];

/** A community is part of the strategic network; a creator is not. */
const COMMUNITY_TABS: readonly LeadTabKey[] = PROSPECT_TABS.flatMap((tab) =>
  tab === 'nearby' ? [tab, 'strategic-network'] : [tab],
);

/** Each kind's tabs, in the order of its page in the CRM portal (Ask AI is the portal's side drawer). */
const LEAD_TABS: Record<LeadKind, readonly LeadTabKey[]> = {
  VENUE_LEAD: [
    'overview',
    'quality',
    'nearby',
    'strategic-network',
    'contacts',
    'commercial',
    'social',
    'services',
    'media',
    'verification',
    'external-surveys',
    'survey',
    'website',
    'reminders',
    'linked-hosts',
    'custom-fields',
    'manual-logs',
    'campaigns',
    'communications',
    'meetings',
    'chats',
    'ask-ai',
  ],
  HOST_LEAD: [
    'overview',
    'quality',
    'nearby',
    'strategic-network',
    'contacts',
    'plans',
    'social',
    'services',
    'media',
    'verification',
    'external-surveys',
    'survey',
    'website',
    'reminders',
    'custom-fields',
    'manual-logs',
    'campaigns',
    'communications',
    'meetings',
    'chats',
    'ask-ai',
  ],
  ECOMM_LEAD: [
    'overview',
    'quality',
    'nearby',
    'contacts',
    'services',
    'media',
    'verification',
    'external-surveys',
    'survey',
    'custom-fields',
    'reminders',
    'manual-logs',
    'campaigns',
    'communications',
    'meetings',
    'chats',
    'ask-ai',
  ],
  CREATOR_LEAD: PROSPECT_TABS,
  COMMUNITY_LEAD: COMMUNITY_TABS,
};

export const leadTabsFor = (kind: LeadKind): readonly LeadTabKey[] => LEAD_TABS[kind];

type Translate = Translator['t'];

/** The portal's tab labels (literal keys, so the localization gate sees them). */
const LABELS: Record<LeadTabKey, (t: Translate, lead: Lead) => string> = {
  overview: (t) => t('crm.common.overview'),
  quality: (t) => t('crm.leadQualityTab.title'),
  nearby: (t) => t('strategic.nearby.tab'),
  'strategic-network': (t) => t('strategic.networkTab'),
  contacts: (t, lead) => t('crm.prospectLeads.contactsCount', { count: lead.contacts.length }),
  commercial: (t) => t('crm.venueLeads.commercial'),
  plans: (t) => t('crm.hostLeads.plansAndTimeline2'),
  social: (t, lead) => t('crm.social.tabLabel', { vars: { count: crmSocialCount(lead) } }),
  services: (t, lead) =>
    t('crm.services.tabLabel', { vars: { count: lead.services_offered?.length ?? 0 } }),
  media: (t) => t('crm.media.tabLabel'),
  verification: (t) => t('crm.verification.tabLabel'),
  'external-surveys': (t) => t('externalSurveyRecords.tabLabel'),
  survey: (t) => t('crm.common.survey'),
  website: (t) => t('crm.common.website'),
  reminders: (t) => t('shell.nav.reminders'),
  'linked-hosts': (t, lead) =>
    t('crm.leadDetail.linkedHostsCount', { count: lead.linked_hosts?.length ?? 0 }),
  'custom-fields': (t) => t('crm.common.customFields2'),
  'manual-logs': (t) => t('crm.common.manualLogs'),
  campaigns: (t) => t('crm.common.campaigns'),
  communications: (t) => t('crm.common.communications'),
  meetings: (t) => t('notetaker.linked.tab'),
  chats: (t) => t('socialChats.tab'),
  'ask-ai': (t) => t('crm.components.askAi'),
};

export const leadTabLabel = (key: LeadTabKey, t: Translate, lead: Lead): string =>
  LABELS[key](t, lead);

const PANES: Record<LeadPaneKey, ComponentType<LeadTabProps>> = {
  quality: LeadQualityTab,
  nearby: NearbyTab,
  'strategic-network': StrategicNetworkTab,
  contacts: LeadContactsTab,
  commercial: LeadCommercialTab,
  plans: LeadPlansTab,
  social: LeadSocialTab,
  services: LeadServicesTab,
  media: MediaTab,
  verification: LeadVerificationTab,
  'external-surveys': ExternalSurveysTab,
  survey: SurveyTab,
  website: WebsitePagesTab,
  reminders: LeadReminders,
  'linked-hosts': LeadLinkedHostsTab,
  'custom-fields': LeadCustomFieldsTab,
  'manual-logs': ManualLogsTab,
  campaigns: CampaignsTab,
  communications: CommsTab,
  meetings: MeetingsTab,
  chats: ChatsTab,
  'ask-ai': AskAiTab,
};

/** The tab's content for a key this kind has, or null for Overview / a key it does not have. */
export function leadPaneFor(kind: LeadKind, key: string): ComponentType<LeadTabProps> | null {
  const tab = LEAD_TABS[kind].find((k) => k === key);
  return tab && tab !== 'overview' ? PANES[tab] : null;
}
