import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import RefreshIcon from '@mui/icons-material/Refresh';
import SettingsIcon from '@mui/icons-material/Settings';
import type { QueryCrmLeadFunnelArgs } from '@duncit/gql-types';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { LEAD_FUNNEL, type LeadFunnel } from '../../api/leadStages.gql';
import { useCrmConfig } from '../../api/useCrmConfig';
import { EMPTY_FUNNEL_FILTERS, LeadFunnelFiltersForm, type LeadFunnelFilterValues } from '../../forms/lead-funnel-filters';
import { STAFF_FILTER_LIMIT, useCrmStaffSearch } from '../../hooks/useCrmStaffSearch';
import FunnelBody from './FunnelBody';
import { ALL_TYPES, funnelTabs, toFunnelInput, type FunnelTab } from './funnelInput';

const TAB_PREFIX = 'leads-funnel';

/**
 * CRM › Leads › CRM Leads Funnel: how far leads get through each lead type's
 * stages (CRM › Leads › Settings › Lead Stages), where they wait too long and
 * where they are lost — for one type or all five, filtered by created date,
 * source, city and assignee, with an optional AI reading beside it.
 */
export default function LeadsFunnelPage() {
  const { t } = useTranslation();
  const items = useMemo(() => funnelTabs(t), [t]);
  const tabs = useTabParam<FunnelTab>({ items, fallback: ALL_TYPES });
  const [filters, setFilters] = useState<LeadFunnelFilterValues>(EMPTY_FUNNEL_FILTERS);
  const input = useMemo(() => toFunnelInput(filters, tabs.value), [filters, tabs.value]);
  const { config } = useCrmConfig();
  const { users } = useCrmStaffSearch('', { limit: STAFF_FILTER_LIMIT });
  const assignees = useMemo(() => users.map((user) => ({ id: user.id, label: user.name || user.email || user.id })), [users]);
  const { data, loading, error, refetch } = useQuery<{ crmLeadFunnel: LeadFunnel }, QueryCrmLeadFunnelArgs>(LEAD_FUNNEL, {
    variables: { input },
    // Stage edits change the funnel, so an opened page always asks again behind what the cache already shows.
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const funnel = data?.crmLeadFunnel;
  const reload = () => fireAndForget(refetch(), logs.portal.crm, 'LeadsFunnel', 'refresh');

  return (
    <Stack spacing={2}>
      <PageHeader
        title={
          <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <FilterAltIcon color="primary" aria-hidden />
            <span>{t('crmFunnel.funnel.title')}</span>
          </Stack>
        }
        subtitle={t('crmFunnel.funnel.subtitle')}
        titleWeight={800}
        actions={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <DuncitButton component={RouterLink} to="/settings/lead-stages" variant="outlined" startIcon={<SettingsIcon />} data-testid="funnel-settings-link">
              {t('crmFunnel.funnel.settings')}
            </DuncitButton>
            <DuncitButton variant="outlined" startIcon={<RefreshIcon />} onClick={reload} disabled={loading} data-testid="funnel-refresh">
              {t('crmFunnel.common.refresh')}
            </DuncitButton>
          </Stack>
        }
      />
      <DuncitTabs
        {...tabs}
        idPrefix={TAB_PREFIX}
        searchable={false}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        aria-label={t('crmFunnel.common.typesAria')}
      />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        <Stack spacing={2}>
          <Card variant="outlined">
            <CardContent>
              <LeadFunnelFiltersForm value={filters} leadSources={config.lead_sources} assignees={assignees} onApply={setFilters} />
            </CardContent>
          </Card>
          {funnel && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="funnel-updated">
              {t('crmFunnel.common.updated', { vars: { time: formatDateTime(funnel.generated_at) } })}
            </Typography>
          )}
          <FunnelBody funnel={funnel} loading={loading} error={error} input={input} allTypes={tabs.value === ALL_TYPES} onRetry={reload} />
        </Stack>
      </Box>
    </Stack>
  );
}
