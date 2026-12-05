import { RefreshControl, ScrollView } from 'react-native';
import { Text, YStack, useTheme } from 'tamagui';

import { usePullRefresh } from '@/components/list-controls';
import { EmptyState } from '@/components/mobile/EmptyState';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { dashboardCsv } from '@/features/dashboard/dashboardCsv';
import type { FunnelChoice, FunnelFilters } from '@/features/leads-funnel/funnelFilters';
import {
  useLeadsDashboard,
  useLeadsDashboardOrder,
  type LeadsDashboardData,
} from '@/features/leads-dashboard/useLeadsDashboard';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { DashboardSection } from '../dashboard/DashboardSection';
import { DashboardTools } from '../dashboard/DashboardTools';
import { useLeadsDashSections } from './useLeadsDashSections';

/** A dashboard with leads: share and arrange, then every section in the person's order. */
function DashboardBody({
  dashboard,
  range,
}: Readonly<{ dashboard: LeadsDashboardData; range: string }>) {
  const { t } = useTranslation();
  const order = useLeadsDashboardOrder();
  const sections = useLeadsDashSections(dashboard);
  const known = order.order.filter((id): id is keyof typeof sections => id in sections);
  return (
    <YStack gap="$3">
      <DashboardTools
        order={order}
        fileName="crm-leads-dashboard.csv"
        csv={() =>
          dashboardCsv(
            t,
            range,
            known.map((id) => sections[id].csv),
          )
        }
      />
      {known.map((id, index) => (
        <DashboardSection
          key={id}
          id={id}
          title={sections[id].title}
          editing={order.editing}
          first={index === 0}
          last={index === known.length - 1}
          onMove={(step) => order.move(id, step)}
        >
          {sections[id].body}
        </DashboardSection>
      ))}
    </YStack>
  );
}

/**
 * The Leads Dashboard for a lead type (or all) and the filters in use:
 * loading, a failed read with a retry, "no leads match", or the sections —
 * pulled down to read again.
 */
export function LeadsDashboardContent({
  choice,
  filters,
  range,
}: Readonly<{ choice: FunnelChoice; filters: FunnelFilters; range: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { dashboard, loading, error, refetch } = useLeadsDashboard(
    choice,
    filters,
    t('crmLeadsDash.loadFailed'),
  );
  const pull = usePullRefresh(refetch, 'crm-app/LeadsDashboard');
  const empty = dashboard?.grand_total === 0;
  return (
    <ScrollView
      contentContainerStyle={{ padding: MOBILE.gutter, paddingTop: 0, gap: 12 }}
      refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
      testID="dash-scroll"
    >
      <Text color="$muted">{t('crmLeadsDash.subtitle')}</Text>
      {dashboard ? null : <StateView loading={loading && !error} error={error} onRetry={refetch} />}
      {dashboard && error ? <StatusBox tone="danger" message={error} testID="dash-error" /> : null}
      {dashboard ? (
        <Text color="$muted" fontSize="$2" testID="dash-updated">
          {t('crmFunnel.common.updated', {
            vars: { time: displayDateTime(dashboard.generated_at) },
          })}
        </Text>
      ) : null}
      {dashboard && empty ? (
        <EmptyState
          icon="dashboard"
          title={t('crmLeadsDash.empty')}
          body={t('crmLeadsDash.emptyHint')}
          testID="dash-empty"
        />
      ) : null}
      {dashboard && !empty ? <DashboardBody dashboard={dashboard} range={range} /> : null}
    </ScrollView>
  );
}
