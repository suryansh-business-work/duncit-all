import ContactsIcon from '@mui/icons-material/Contacts';
import GroupsIcon from '@mui/icons-material/Groups';
import EventIcon from '@mui/icons-material/Event';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import LanguageIcon from '@mui/icons-material/Language';
import EventNoteIcon from '@mui/icons-material/EventNote';
import ForumIcon from '@mui/icons-material/Forum';
import AssignmentIcon from '@mui/icons-material/Assignment';
import type { HostLead } from '../../../api/crm.types';
import { LeadDetailCard, LeadDetailRow } from '../../../components/LeadDetailCard';
import ContactsTab from '../../../components/contacts-tab';
import type { LeadTab } from '../../../components/LeadTabs';
import { leadCampaignsTab } from '../../../components/leadCampaignsTab';
import { leadServicesTab } from '../../../components/leadServicesTab';
import { leadSocialTab } from '../../../components/leadSocialTab';
import { leadMediaTab } from '../../../components/lead-media/leadMediaTab';
import { leadVerificationTab } from '../../../components/lead-verification-tab/leadVerificationTab';
import { leadExternalSurveysTab } from '../../../components/external-surveys/leadExternalSurveysTab';
import CommsLogsSection from '../../../components/CommsLogsSection';
import { socialChatsTab } from '../../../components/social-chats/socialChatsTab';
import ManualLogsTab from '../../../components/ManualLogsTab';
import WebsitePagesTab from '../../../components/website-pages-tab';
import RemindersTab from '../../../components/reminders-tab';
import LeadSurveyTab from '../../../components/lead-survey/LeadSurveyTab';
import { leadQualityTab } from '../../../components/lead-quality-tab';
import { nearbyTab } from '../../../components/strategic-network/nearbyTab';
import { strategicNetworkTab } from '../../../components/strategic-network/strategicNetworkTab';
import { leadMeetingsTab } from '../../../components/notetaker/leadMeetingsTab';
import DynamicValuesView from '../../../components/DynamicValuesView';
import { joinList, type leadDate, type TranslateFn } from './helpers';
import HostOverviewTab from './HostOverviewTab';

interface BuildArgs {
  lead: HostLead;
  t: TranslateFn;
  followUpLabel: string;
  preferredDate: ReturnType<typeof leadDate>;
}

/** Tab definitions for the host lead detail page. */
export function buildHostLeadTabs({ lead, t, followUpLabel, preferredDate }: BuildArgs): LeadTab[] {
  return [
    {
      value: 'overview',
      label: t('crm.common.overview'),
      icon: <GroupsIcon fontSize="small" />,
      render: () => <HostOverviewTab lead={lead} t={t} followUpLabel={followUpLabel} />,
    },

    leadQualityTab('HOST_LEAD', lead.id, t),
    nearbyTab('HOST_LEAD', lead.id, t),
    strategicNetworkTab('HOST', lead.id, t),

    {
      value: 'contacts',
      label: t('crm.prospectLeads.contactsCount', { count: lead.contacts.length }),
      icon: <ContactsIcon fontSize="small" />,
      render: () => (
        <ContactsTab entity="HOST_LEAD" leadId={lead.id} leadName={lead.host_name} contacts={lead.contacts} />
      ),
    },

    {
      value: 'plans',
      label: t('crm.hostLeads.plansAndTimeline2'),
      icon: <EventIcon fontSize="small" />,
      render: () => (
        <LeadDetailCard title={t('crm.hostLeads.plansAndTimeline')} icon={<EventIcon color="primary" />}>
          <LeadDetailRow label={t('crm.hostLeads.budget')} value={lead.budget_range || '—'} />
          <LeadDetailRow label={t('crm.hostLeads.revenueModels')} value={joinList(lead.revenue_models)} />
          <LeadDetailRow label={t('crm.hostLeads.needsVenue')} value={lead.need_venue ? t('shell.common.yes') : t('shell.common.no')} />
          <LeadDetailRow label={t('crm.hostLeads.needsVendor')} value={lead.need_vendor ? t('shell.common.yes') : t('shell.common.no')} />
          <LeadDetailRow label={t('crm.hostLeads.preferredDate')} value={preferredDate ?? '—'} />
          <LeadDetailRow label={t('crm.hostLeads.preferredDay')} value={lead.preferred_day || '—'} />
          <LeadDetailRow label={t('crm.hostLeads.preferredSlot')} value={lead.preferred_time_slot || '—'} />
        </LeadDetailCard>
      ),
    },

    leadSocialTab(lead, t),
    leadServicesTab(lead.services_offered, t),
    leadMediaTab('HOST_LEAD', lead.id, t),
    leadVerificationTab('HOST_LEAD', lead.id, t),
    leadExternalSurveysTab('HOST_LEAD', lead.id, t),

    {
      value: 'survey',
      label: t('crm.common.survey'),
      icon: <AssignmentIcon fontSize="small" />,
      render: () => <LeadSurveyTab entity="HOST_LEAD" leadId={lead.id} />,
    },

    {
      value: 'website',
      label: t('crm.common.website'),
      icon: <LanguageIcon fontSize="small" />,
      render: () => <WebsitePagesTab entity="HOST_LEAD" leadId={lead.id} website={lead.website} />,
    },

    {
      value: 'reminders',
      label: t('shell.nav.reminders'),
      icon: <EventAvailableIcon fontSize="small" />,
      render: () => <RemindersTab entity="HOST_LEAD" leadId={lead.id} />,
    },

    {
      value: 'custom-fields',
      label: t('crm.common.customFields2'),
      icon: <EventNoteIcon fontSize="small" />,
      render: () => (
        <LeadDetailCard
          title={t('crm.common.customFields')}
          subtitle={t('crm.common.adminDefinedFieldsFromSettingsDynamic')}
        >
          <DynamicValuesView entity="HOST_LEAD" json={lead.dynamic_values_json} />
        </LeadDetailCard>
      ),
    },

    {
      value: 'manual-logs',
      label: t('crm.common.manualLogs'),
      icon: <EventNoteIcon fontSize="small" />,
      render: () => (
        <ManualLogsTab entityType="HOST_LEAD" entityId={lead.id} activities={lead.activity_log} />
      ),
    },

    leadCampaignsTab('HOST_LEAD', lead.id, t),

    {
      value: 'communications',
      label: t('crm.common.communications'),
      icon: <ForumIcon fontSize="small" />,
      render: () => <CommsLogsSection entityType="HOST_LEAD" entityId={lead.id} />,
    },

    leadMeetingsTab('HOST_LEAD', lead.id, lead.host_name, t),
    socialChatsTab('HOST_LEAD', lead.id, t),
  ];
}
