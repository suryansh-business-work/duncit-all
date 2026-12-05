import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { QueryCrmLeadsDashboardArgs } from '@duncit/gql-types';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { LEADS_DASHBOARD, type LeadsDashboard } from '../../api/leadsDashboard.gql';
import { useCrmConfig } from '../../api/useCrmConfig';
import { EMPTY_FUNNEL_FILTERS, LeadFunnelFiltersForm, type LeadFunnelFilterValues } from '../../forms/lead-funnel-filters';
import { STAFF_FILTER_LIMIT, useCrmStaffSearch } from '../../hooks/useCrmStaffSearch';
import { ALL_TYPES, funnelTabs, type FunnelTab } from '../leads-funnel/funnelInput';
import DashboardBody from './DashboardBody';
import { toDashboardInput } from './dashboardInput';

const TAB_PREFIX = 'leads-dashboard';

/**
 * CRM › Leads › Leads Dashboard: every lead in the CRM counted on the server —
 * the grand total (all five lead types plus WhatsApp leads), where leads come
 * from, where they stand, how good they are and who works on them — for one
 * type or all, filtered by created date, source, city, assignee and priority.
 */
export default function LeadsDashboardPage() {
  const { t } = useTranslation();
  const items = useMemo(() => funnelTabs(t, 'dash'), [t]);
  const tabs = useTabParam<FunnelTab>({ items, fallback: ALL_TYPES });
  const [filters, setFilters] = useState<LeadFunnelFilterValues>(EMPTY_FUNNEL_FILTERS);
  const input = useMemo(() => toDashboardInput(filters, tabs.value), [filters, tabs.value]);
  const { config } = useCrmConfig();
  const { users } = useCrmStaffSearch('', { limit: STAFF_FILTER_LIMIT });
  const assignees = useMemo(() => users.map((user) => ({ id: user.id, label: user.name || user.email || user.id })), [users]);
  const { data, loading, error, refetch } = useQuery<{ crmLeadsDashboard: LeadsDashboard }, QueryCrmLeadsDashboardArgs>(LEADS_DASHBOARD, {
    variables: { input },
    // Leads change all day, so an opened page always asks again behind what the cache already shows.
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const dashboard = data?.crmLeadsDashboard;
  const reload = () => fireAndForget(refetch(), logs.portal.crm, 'LeadsDashboard', 'refresh');

  return (
    <Stack spacing={2}>
      <PageHeader
        title={
          <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <DashboardIcon color="primary" aria-hidden />
            <span>{t('crmLeadsDash.title')}</span>
          </Stack>
        }
        subtitle={t('crmLeadsDash.subtitle')}
        titleWeight={800}
        actions={
          <DuncitButton variant="outlined" startIcon={<RefreshIcon />} onClick={reload} disabled={loading} data-testid="dash-refresh">
            {t('crmFunnel.common.refresh')}
          </DuncitButton>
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
              <LeadFunnelFiltersForm
                value={filters}
                leadSources={config.lead_sources}
                priorities={config.priorities}
                assignees={assignees}
                onApply={setFilters}
              />
            </CardContent>
          </Card>
          {dashboard && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="dash-updated">
              {t('crmFunnel.common.updated', { vars: { time: formatDateTime(dashboard.generated_at) } })}
            </Typography>
          )}
          <DashboardBody dashboard={dashboard} loading={loading} error={error} onRetry={reload} />
        </Stack>
      </Box>
    </Stack>
  );
}
