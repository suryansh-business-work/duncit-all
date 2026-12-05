import { useMemo } from 'react';
import { useTheme } from '@mui/material/styles';
import type { DashboardWidget } from '@duncit/dashboard';
import { useTranslation } from '@duncit/shell';
import { CRM_LEADS_DASHBOARD_LAYOUT as LAYOUT } from '@duncit/utils';
import type { DashboardOwner, DashboardTypeRow, LeadsDashboard } from '../../api/leadsDashboard.gql';
import AnalyticsTable from '../lead-quality-analytics/AnalyticsTable';
import DashboardTiles from './DashboardTiles';
import SliceBars from './SliceBars';
import SliceDoughnut from './SliceDoughnut';
import TrendChart from './TrendChart';
import WhatsappWidget from './WhatsappWidget';
import { ownerColumns, typeColumns } from './dashboardColumns';
import { COLOURS, contactRows, doughnutOf, sliceRows, stageRows, typeSlices } from './widgetRows';

const typeId = (row: DashboardTypeRow) => row.entity_type;
const ownerId = (row: DashboardOwner) => row.owner_id;
const ownerSearch = (row: DashboardOwner) => row.name;

/** Every widget of the Leads Dashboard, each in the slot the shared layout gives it (the CRM app stacks the same sections). */
export function useDashboardWidgets(dashboard: LeadsDashboard): DashboardWidget[] {
  const { t } = useTranslation();
  const theme = useTheme();
  return useMemo(() => {
    const typeSearch = (row: DashboardTypeRow) => t(`crmLeadsDash.type.${row.entity_type}`);
    const section = (id: keyof typeof LAYOUT, titleKey: string, content: DashboardWidget['content']): DashboardWidget => ({
      id,
      title: t(`crmLeadsDash.section.${titleKey}`),
      defaultLayout: LAYOUT[id],
      minW: 3,
      minH: 4,
      content,
    });
    const quality = sliceRows(t, theme, dashboard.quality_bands, { group: 'band', colours: COLOURS.BAND });
    return [
      { id: 'tiles', bare: true, fitContent: true, defaultLayout: LAYOUT.tiles, content: <DashboardTiles dashboard={dashboard} /> },
      section('trend', 'trend', <TrendChart trend={dashboard.trend} bucket={dashboard.trend_bucket} />),
      section('by-type', 'byType', <SliceDoughnut title={t('crmLeadsDash.section.byType')} slices={typeSlices(t, theme, dashboard)} />),
      section('stages', 'stages', <SliceBars rows={stageRows(t, theme, dashboard)} testId="dash-stages" />),
      section(
        'priorities',
        'priorities',
        <SliceDoughnut title={t('crmLeadsDash.section.priorities')} slices={doughnutOf(sliceRows(t, theme, dashboard.priorities, { colours: COLOURS.PRIORITY }))} />
      ),
      section('quality', 'quality', <SliceDoughnut title={t('crmLeadsDash.section.quality')} slices={doughnutOf(quality)} />),
      section('sources', 'sources', <SliceBars rows={sliceRows(t, theme, dashboard.sources, { colour: COLOURS.secondary })} testId="dash-sources" />),
      section('cities', 'cities', <SliceBars rows={sliceRows(t, theme, dashboard.cities, { colour: COLOURS.info })} testId="dash-cities" />),
      section(
        'follow-ups',
        'followUps',
        <SliceBars rows={sliceRows(t, theme, dashboard.follow_ups, { group: 'followUp', colours: COLOURS.FOLLOW_UP })} testId="dash-follow-ups" />
      ),
      section('ages', 'ages', <SliceBars rows={sliceRows(t, theme, dashboard.ages, { group: 'age', colour: COLOURS.primary })} testId="dash-ages" />),
      section('contact', 'contact', <SliceBars rows={contactRows(t, theme, dashboard)} scale={dashboard.totals.total} testId="dash-contact" />),
      section('whatsapp', 'whatsapp', <WhatsappWidget whatsapp={dashboard.whatsapp} />),
      {
        ...section(
          'types-table',
          'byType',
          <AnalyticsTable
            tableId="crm.leadsDashboard.types"
            ariaLabel={t('crmLeadsDash.section.byType')}
            rows={dashboard.by_type}
            columns={typeColumns(t)}
            getRowId={typeId}
            searchOf={typeSearch}
            emptyText={t('crmLeadsDash.empty')}
          />
        ),
        disablePadding: true,
      },
      {
        ...section(
          'owners',
          'owners',
          <AnalyticsTable
            tableId="crm.leadsDashboard.owners"
            ariaLabel={t('crmLeadsDash.section.owners')}
            rows={dashboard.owners}
            columns={ownerColumns(t)}
            getRowId={ownerId}
            searchOf={ownerSearch}
            emptyText={t('crmLeadsDash.noOwners')}
            defaultSort={{ field: 'total', dir: 'desc' }}
          />
        ),
        disablePadding: true,
      },
    ];
  }, [dashboard, t, theme]);
}
