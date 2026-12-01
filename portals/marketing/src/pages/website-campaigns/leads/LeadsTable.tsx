import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Link, Stack } from '@mui/material';
import type { WebsiteCampaignLead } from '@duncit/gql-types';
import { DuncitTable, EM_DASH, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { DetailsDrawer, InfoRow, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { LEAD_TYPE_LABEL } from '../../website-experience/copy/field-copy';
import { DEVICE_LABEL, optionsOf, SITE_LABEL } from '../../website-experience/copy/words';
import { SITES } from '../../website-experience/types';
import { OUTCOMES, OUTCOME_COLORS, OUTCOME_LABEL } from '../copy';
import { WEBSITE_CAMPAIGN_LEADS_TABLE } from '../queries';

type Lead = WebsiteCampaignLead;

const LEAD_TYPES = ['GENERAL', 'VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD'] as const;
/** Read here, and neither ordered nor narrowed by: the search looks in the name and the city. */
const SHOWN = { sortable: false, filterable: false } as const;
const getRowId = (row: Lead) => row.id;

const outcomeChip = (t: Translate, { outcome }: Lead) => <StatusChip status={outcome} colorMap={OUTCOME_COLORS} label={t(OUTCOME_LABEL[outcome])} />;

function columnsOf(t: Translate, formatDateTime: (date: Date) => string): DuncitColumn<Lead>[] {
  return [
    dateColumn<Lead>({ field: 'created_at', headerName: t('marketing.websiteCampaigns.lead.sentAt'), hide: false, width: 190, formatDate: formatDateTime }),
    { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 160, ...SHOWN, valueGetter: (row) => row.name },
    { field: 'email', headerName: t('shell.common.email'), type: 'text', width: 200, ...SHOWN, valueGetter: (row) => row.email || EM_DASH },
    { field: 'phone', headerName: t('shell.common.phone'), type: 'text', width: 150, ...SHOWN, valueGetter: (row) => row.phone || EM_DASH },
    { field: 'lead_type', headerName: t('marketing.websiteCampaigns.lead.type'), type: 'enum', options: optionsOf(LEAD_TYPES, LEAD_TYPE_LABEL, t), width: 170, valueGetter: (row) => t(LEAD_TYPE_LABEL[row.lead_type]) },
    { field: 'outcome', headerName: t('marketing.websiteCampaigns.lead.outcome'), type: 'enum', options: optionsOf(OUTCOMES, OUTCOME_LABEL, t), width: 170, valueGetter: (row) => t(OUTCOME_LABEL[row.outcome]), cellRenderer: (row) => outcomeChip(t, row) },
    { field: 'site', headerName: t('marketing.websiteExperience.website'), type: 'enum', options: optionsOf(SITES, SITE_LABEL, t), width: 180, valueGetter: (row) => t(SITE_LABEL[row.site]) },
    { field: 'path', headerName: t('marketing.websiteExperience.page'), type: 'text', width: 150, ...SHOWN, valueGetter: (row) => row.path },
    { field: 'variant', headerName: t('marketing.websiteCampaigns.variant.one'), type: 'text', width: 110, ...SHOWN, valueGetter: (row) => row.variant ?? EM_DASH },
  ];
}

/** One form somebody sent. The CRM lead opens from here; the contacts are shown as the server sends them. */
function LeadDrawer({ lead, onClose }: Readonly<{ lead: Lead; onClose: () => void }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const rows: [string, string | null | undefined][] = [
    [t('marketing.websiteCampaigns.lead.sentAt'), formatDateTime(lead.created_at)],
    [t('marketing.websiteCampaigns.lead.type'), t(LEAD_TYPE_LABEL[lead.lead_type])],
    [t('shell.common.email'), lead.email],
    [t('shell.common.phone'), lead.phone],
    [t('marketing.websiteExperience.option.askCity'), lead.city],
    [t('marketing.websiteExperience.option.askMessage'), lead.message],
    [t('marketing.websiteExperience.website'), t(SITE_LABEL[lead.site])],
    [t('marketing.websiteExperience.page'), lead.path],
    [t('marketing.websiteExperience.rule.devices'), t(DEVICE_LABEL[lead.device])],
    [t('marketing.websiteCampaigns.variant.one'), lead.variant],
    [t('marketing.websiteCampaigns.lead.source'), [lead.utm_source, lead.utm_medium, lead.utm_campaign].filter(Boolean).join(' / ')],
    [t('marketing.websiteCampaigns.lead.failure'), lead.failure],
  ];
  return (
    <DetailsDrawer open title={lead.name} subtitle={lead.campaign_name} closeLabel={t('shell.common.close')} onClose={onClose}>
      <Stack spacing={2}>
        <Box>{outcomeChip(t, lead)}</Box>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <InfoRow key={label} label={label} value={value} />
          ))}
        {lead.crm_url && (
          <Link href={lead.crm_url} target="_blank" rel="noopener noreferrer">
            {t('marketing.websiteCampaigns.lead.openCrm')}
          </Link>
        )}
      </Stack>
    </DetailsDrawer>
  );
}

/** The forms people sent from a campaign, newest first. */
export default function LeadsTable({ campaignId }: Readonly<{ campaignId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [opened, setOpened] = useState<Lead | null>(null);
  const fetchRows = useApolloTableFetch<Lead>(client, WEBSITE_CAMPAIGN_LEADS_TABLE, 'websiteCampaignLeadsTable', { extraFilters: [{ field: 'campaign_id', op: 'eq', value: campaignId }] }, [campaignId]);
  const columns = useMemo(() => columnsOf(t, formatDateTime), [formatDateTime, t]);

  return (
    <>
      <DuncitTable<Lead>
        ariaLabel={t('marketing.websiteCampaigns.tab.leads')}
        tableId="website-campaign-leads"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpened}
        emptyText={t('marketing.websiteCampaigns.lead.empty')}
        searchPlaceholder={t('marketing.websiteCampaigns.lead.search')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
      {opened && <LeadDrawer lead={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
