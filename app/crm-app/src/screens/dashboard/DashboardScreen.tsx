import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useTheme } from 'tamagui';
import type { CrmDashboardRange, CrmDateWindow } from '@duncit/utils';

import { BarChartCard } from '@/components/BarChartCard';
import { KpiGrid } from '@/components/KpiGrid';
import { usePullRefresh } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { dashboardCsv } from '@/features/dashboard/dashboardCsv';
import { useDashboard } from '@/features/dashboard/useDashboard';
import { useDashboardOrder } from '@/features/dashboard/useDashboardOrder';
import { useTranslation } from '@/hooks/useTranslation';
import { DASHBOARD_RANGE_KEY, DashboardRangePicker } from './DashboardRangePicker';
import { DashboardSection } from './DashboardSection';
import { DashboardTools } from './DashboardTools';
import { useDashboardSections } from './useDashboardSections';

/**
 * The CRM portal's Dashboard: venue and host leads for a date range — the KPI
 * tiles, leads by stage, by priority, by super category and the services mix,
 * counted by the same shared functions as the portal, in the order the person
 * arranged them here or there.
 */
export function DashboardScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [range, setRange] = useState<CrmDashboardRange>('month');
  const [custom, setCustom] = useState<CrmDateWindow>({});
  const d = useDashboard(
    range,
    {
      uncategorised: t('crmApp.dashboard.uncategorised'),
      loadFailed: t('crmApp.common.loadFailed'),
    },
    custom,
  );
  const order = useDashboardOrder();
  const { kpis, charts } = useDashboardSections(d);
  const pull = usePullRefresh(d.refetch, 'crm-app/Dashboard');
  const ready = !d.loading && !d.error;

  const bodyOf = (id: string) => {
    if (id === kpis.id) return { title: kpis.title, body: <KpiGrid items={kpis.kpis} /> };
    const chart = charts.find((entry) => entry.id === id);
    if (!chart) return null;
    return {
      title: chart.title,
      body: (
        <BarChartCard
          title={chart.title}
          caption={chart.caption}
          legend={chart.legend}
          empty={t('crmApp.dashboard.empty')}
          testID={chart.testID}
          rows={chart.bars}
        />
      ),
    };
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
      testID="dashboard-scroll"
    >
      <DashboardRangePicker range={range} onRange={setRange} custom={custom} onCustom={setCustom} />
      <DashboardTools
        order={order}
        csv={ready ? () => dashboardCsv(t, t(DASHBOARD_RANGE_KEY[range]), [kpis, ...charts]) : null}
      />
      {ready ? (
        order.order.map((id, index) => {
          const section = bodyOf(id);
          if (!section) return null;
          return (
            <DashboardSection
              key={id}
              id={id}
              title={section.title}
              editing={order.editing}
              first={index === 0}
              last={index === order.order.length - 1}
              onMove={(step) => order.move(id, step)}
            >
              {section.body}
            </DashboardSection>
          );
        })
      ) : (
        <StateView loading={d.loading} error={d.error} onRetry={d.refetch} />
      )}
    </ScrollView>
  );
}
