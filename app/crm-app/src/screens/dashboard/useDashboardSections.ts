import { useMemo } from 'react';
import type { CrmDashboardWidgetId } from '@duncit/utils';

import type { BarRow } from '@/components/BarRows';
import type { Kpi } from '@/components/KpiGrid';
import type { useDashboard } from '@/features/dashboard/useDashboard';
import { useTranslation } from '@/hooks/useTranslation';

type Numbers = Pick<
  ReturnType<typeof useDashboard>,
  'totals' | 'stages' | 'priorities' | 'services' | 'superCategories'
>;

interface Chart {
  id: Exclude<CrmDashboardWidgetId, 'kpis'>;
  title: string;
  caption: string;
  testID: string;
  bars: BarRow[];
  /** What each coloured part of a bar is; one part needs no legend. */
  names: Readonly<Record<string, string>>;
  legend?: { label: string; color: string }[];
}

export interface DashboardSections {
  kpis: { id: 'kpis'; title: string; kpis: Kpi[] };
  charts: Chart[];
}

const VENUE = '$accentText';
const HOST = '$info';

/** The dashboard's five sections with their numbers, under the ids a saved arrangement refers to. */
export function useDashboardSections(numbers: Numbers): DashboardSections {
  const { t } = useTranslation();
  const { totals, stages, priorities, services, superCategories } = numbers;
  return useMemo(() => {
    const names = { venue: t('crmApp.dashboard.venue'), host: t('crmApp.dashboard.host') };
    const legend = [
      { label: names.venue, color: VENUE },
      { label: names.host, color: HOST },
    ];
    const splitRow = (key: string, label: string, venue: number, host: number): BarRow => ({
      key,
      label,
      segments: [
        { key: 'venue', value: venue, color: VENUE },
        { key: 'host', value: host, color: HOST },
      ],
      description: `${label}: ${t('crmApp.dashboard.split', { vars: { venue, host } })}`,
    });
    const countRow = (label: string, count: number, color: string): BarRow => ({
      key: label,
      label,
      segments: [{ key: 'count', value: count, color }],
      description: `${label}: ${count}`,
    });
    return {
      kpis: {
        id: 'kpis',
        title: t('crmApp.dashboard.keyNumbers'),
        kpis: [
          {
            key: 'venue',
            label: t('shell.nav.venueLeads'),
            value: String(totals.venue),
            icon: 'location-on',
            tone: 'accentText',
          },
          {
            key: 'host',
            label: t('shell.nav.hostLeads'),
            value: String(totals.host),
            icon: 'groups',
            tone: 'info',
          },
          {
            key: 'total',
            label: t('crm.common.totalLeads'),
            value: String(totals.total),
            icon: 'assessment',
            tone: 'success',
          },
          {
            key: 'won',
            label: t('crm.dashboard.won'),
            value: `${totals.conversionRate.toFixed(0)}%`,
            icon: 'trending-up',
            tone: 'warning',
          },
          {
            key: 'services',
            label: t('shell.nav.servicesOffered'),
            value: String(services.serviceTotals.uniqueServices),
            icon: 'contacts',
            tone: 'accentText',
          },
        ],
      },
      charts: [
        {
          id: 'stage-chart',
          title: t('crm.dashboard.leadsByStage'),
          caption: t('crmApp.dashboard.stageCaption'),
          testID: 'chart-stage',
          legend,
          names,
          bars: stages.map((s) => splitRow(s.stage, s.stage, s.venue, s.host)),
        },
        {
          id: 'priority-chart',
          title: t('crm.dashboard.leadsByPriority'),
          caption: t('crmApp.dashboard.priorityCaption'),
          testID: 'chart-priority',
          names: {},
          bars: priorities.map((p) => countRow(p.label, p.count, '$warning')),
        },
        {
          id: 'super-category-chart',
          title: t('crm.dashboard.leadsBySuperCategory'),
          caption: t('crmApp.dashboard.categoryCaption'),
          testID: 'chart-category',
          legend,
          names,
          bars: superCategories.map((c) => splitRow(c.super_category_id, c.label, c.venue, c.host)),
        },
        {
          id: 'services-chart',
          title: t('crm.dashboard.servicesMix'),
          caption: t('crmApp.dashboard.servicesCaption'),
          testID: 'chart-services',
          names: {},
          bars: services.services.map((s) => countRow(s.label, s.count, '$success')),
        },
      ],
    };
  }, [t, totals, stages, priorities, services, superCategories]);
}
