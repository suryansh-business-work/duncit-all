import { Card, CardContent, Divider, Stack, Typography } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import ContactsIcon from '@mui/icons-material/Contacts';
import StorefrontIcon from '@mui/icons-material/Storefront';
import LanguageIcon from '@mui/icons-material/Language';
import StickyNote2Icon from '@mui/icons-material/StickyNote2';
import EventNoteIcon from '@mui/icons-material/EventNote';
import ForumIcon from '@mui/icons-material/Forum';
import AssignmentIcon from '@mui/icons-material/Assignment';
import type { EcommLead } from '../../api/crm.types';
import { LeadDetailCard, LeadDetailRow } from '../../components/LeadDetailCard';
import ContactsTab from '../../components/contacts-tab';
import { leadCampaignsTab } from '../../components/leadCampaignsTab';
import { leadServicesTab } from '../../components/leadServicesTab';
import { leadMediaTab } from '../../components/lead-media/leadMediaTab';
import { leadVerificationTab } from '../../components/lead-verification-tab/leadVerificationTab';
import { leadExternalSurveysTab } from '../../components/external-surveys/leadExternalSurveysTab';
import CommsLogsSection from '../../components/CommsLogsSection';
import { socialChatsTab } from '../../components/social-chats/socialChatsTab';
import ManualLogsTab from '../../components/ManualLogsTab';
import { remindersTab } from '../../components/reminders-tab/remindersTab';
import ExternalLink from '../../components/ExternalLink';
import SocialLinksRows from '../../components/SocialLinksRows';
import LeadSurveyTab from '../../components/lead-survey/LeadSurveyTab';
import { nearbyTab } from '../../components/strategic-network/nearbyTab';
import { leadMeetingsTab } from '../../components/notetaker/leadMeetingsTab';
import { leadQualityTab } from '../../components/lead-quality-tab';
import DynamicValuesView from '../../components/DynamicValuesView';
import type { LeadTab } from '../../components/LeadTabs';
import { formatDateTime, formatDate as adminDate } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';

const joinList = (values?: string[] | null) => (values?.length ? values.join(', ') : '—');

const leadDate = (iso?: string | null) => adminDate(iso) || null;

function OverviewTab({ lead }: Readonly<{ lead: EcommLead }>) {
  const { t } = useTranslation();
  const followUpLabel = leadDate(lead.next_follow_up_date) ?? '—';
  return (
    <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2.5}>
      <Stack spacing={2.5} sx={{ flex: 1, minWidth: 0 }}>
        <LeadDetailCard title={t('crm.ecommLeads.sellerDetails')} icon={<StorefrontIcon color="primary" />}>
          <LeadDetailRow label={t('crm.common.superCategory2')} value={lead.super_category?.name || '—'} />
          <LeadDetailRow label={t('crm.common.brand')} value={lead.brand_name || '—'} />
          <LeadDetailRow label={t('crm.ecommLeads.businessType')} value={lead.business_type || '—'} />
          <LeadDetailRow label={t('crm.common.productCategories')} value={joinList(lead.product_categories)} />
          <LeadDetailRow label={t('crm.ecommLeads.catalogueSize')} value={lead.catalog_size || '—'} />
          <LeadDetailRow label={t('crm.ecommLeads.priceRange')} value={lead.price_range || '—'} />
          <LeadDetailRow label={t('shell.nav.fulfilment')} value={lead.fulfilment_mode || '—'} />
          <LeadDetailRow label={t('crm.ecommLeads.monthlyOrders')} value={lead.monthly_orders || '—'} />
        </LeadDetailCard>

        <LeadDetailCard title={t('crm.common.location')} icon={<LocationOnIcon color="primary" />}>
          <LeadDetailRow label={t('crm.common.city')} value={lead.city || '—'} />
          <LeadDetailRow label={t('crm.common.area')} value={lead.area || '—'} />
        </LeadDetailCard>

        <LeadDetailCard title={t('crm.ecommLeads.taxAndOnlinePresence')} icon={<LanguageIcon color="primary" />}>
          <LeadDetailRow label={t('crm.ecommLeads.gstNumber')} value={lead.gst_number || '—'} />
          <LeadDetailRow label={t('crm.common.gstApplicable')} value={lead.gst_applicable ? t('shell.common.yes') : t('shell.common.no')} />
          <LeadDetailRow
            label={t('crm.common.website')}
            value={lead.website ? <ExternalLink variant="body2" href={lead.website} /> : '—'}
          />
          <LeadDetailRow
            label={t('crm.common.instagram')}
            value={lead.instagram_link ? <ExternalLink variant="body2" href={lead.instagram_link} /> : '—'}
          />
          <SocialLinksRows links={lead.social_links} />
          <LeadDetailRow label={t('crm.ecommLeads.marketplaces')} value={joinList(lead.marketplace_links)} />
        </LeadDetailCard>
      </Stack>

      <Stack spacing={2.5} sx={{ width: { lg: 360 }, flexShrink: 0 }}>
        <Card>
          <CardContent>
            <Stack
              direction="row"
              spacing={1}
              sx={{
                alignItems: "center",
                mb: 1.25
              }}>
              <StickyNote2Icon color="primary" />
              <Typography component="h2" variant="subtitle1" sx={{
                fontWeight: 800
              }}>
                {t('crm.prospectLeads.leadTracking')}
              </Typography>
            </Stack>
            <LeadDetailRow label={t('crm.common.source')} value={lead.lead_source || '—'} />
            <LeadDetailRow label={t('crm.common.assignedTo')} value={lead.assigned_to || '—'} />
            <LeadDetailRow label={t('crm.leadDetail.followUp')} value={followUpLabel} />
            <Divider sx={{ my: 1 }} />
            <LeadDetailRow label={t('shell.common.created')} value={lead.created_at ? formatDateTime(lead.created_at) : '—'} />
            <LeadDetailRow label={t('shell.common.updated')} value={lead.updated_at ? formatDateTime(lead.updated_at) : '—'} />
            {lead.notes && (
              <>
                <Divider sx={{ my: 1 }} />
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    fontWeight: 700,
                    letterSpacing: 0.4
                  }}>
                  {t('crm.leadDetail.notesCaption')}
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                  {lead.notes}
                </Typography>
              </>
            )}
          </CardContent>
        </Card>
      </Stack>
    </Stack>
  );
}

type Translate = ReturnType<typeof useTranslation>['t'];

/** Tab definitions for the ecomm lead detail page. */
export function buildEcommLeadTabs(lead: EcommLead, t: Translate): LeadTab[] {
  return [
    {
      value: 'overview',
      label: t('crm.common.overview'),
      icon: <StorefrontIcon fontSize="small" />,
      render: () => <OverviewTab lead={lead} />,
    },
    leadQualityTab('ECOMM_LEAD', lead.id, t),
    nearbyTab('ECOMM_LEAD', lead.id, t),
    {
      value: 'contacts',
      label: t('crm.prospectLeads.contactsCount', { count: lead.contacts.length }),
      icon: <ContactsIcon fontSize="small" />,
      render: () => (
        <ContactsTab entity="ECOMM_LEAD" leadId={lead.id} leadName={lead.seller_name} contacts={lead.contacts} />
      ),
    },
    leadServicesTab(lead.services_offered, t),
    leadMediaTab('ECOMM_LEAD', lead.id, t),
    leadVerificationTab('ECOMM_LEAD', lead.id, t),
    leadExternalSurveysTab('ECOMM_LEAD', lead.id, t),
    {
      value: 'survey',
      label: t('crm.common.survey'),
      icon: <AssignmentIcon fontSize="small" />,
      render: () => <LeadSurveyTab entity="ECOMM_LEAD" leadId={lead.id} />,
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
          <DynamicValuesView entity="ECOMM_LEAD" json={lead.dynamic_values_json} />
        </LeadDetailCard>
      ),
    },
    remindersTab('ECOMM_LEAD', lead.id, t),
    {
      value: 'manual-logs',
      label: t('crm.common.manualLogs'),
      icon: <EventNoteIcon fontSize="small" />,
      render: () => (
        <ManualLogsTab entityType="ECOMM_LEAD" entityId={lead.id} activities={lead.activity_log} />
      ),
    },
    leadCampaignsTab('ECOMM_LEAD', lead.id, t),
    {
      value: 'communications',
      label: t('crm.common.communications'),
      icon: <ForumIcon fontSize="small" />,
      render: () => <CommsLogsSection entityType="ECOMM_LEAD" entityId={lead.id} />,
    },
    leadMeetingsTab('ECOMM_LEAD', lead.id, lead.seller_name, t),
    socialChatsTab('ECOMM_LEAD', lead.id, t),
  ];
}
