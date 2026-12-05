import { CRM_FUNNEL_BUNDLE, CRM_LEADS_DASHBOARD_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';
import { crmLeadsDashBarWidth, crmLeadsDashLargest, crmLeadsDashSliceKey, crmLeadsDashTileText, crmLeadsDashTiles, type CrmLeadsDashWordedGroup } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

/** The shipped English — what the CRM portal and app print before the server's copy arrives. */
const { t } = createTranslator({ locale: 'en-IN', fallback: { ...flattenCatalogue(CRM_FUNNEL_BUNDLE), ...flattenCatalogue(CRM_LEADS_DASHBOARD_BUNDLE) } });

interface TilesMock {
  /** Leads of the five CRM lead types under the filters. */
  crm_leads: number;
  /** WhatsApp leads; -1 when they are left out (a type, assignee, source or priority is picked). */
  whatsapp_leads: number;
  won: number;
  lost: number;
  /** The average Lead Quality Score; -1 when no lead is scored. */
  avg_quality: number;
}

interface SlicesMock {
  /** The worded group the keys belong to (band, followUp, age, waStage, type); blank for values named by the data (sources, cities). */
  group: CrmLeadsDashWordedGroup | '';
  /** The slices as the server counts them. */
  slices: { key: string; count: number }[];
}

export const crmLeadsDashboardDemos: PackageDemo[] = [
  defineDemo<TilesMock>({
    id: 'crm-leads-dashboard-tiles',
    title: 'crm-leads-dashboard — the headline tiles',
    note:
      'The grand total adds every lead type and the WhatsApp leads. Set whatsapp_leads to -1: the WhatsApp tile goes and the total is the CRM leads alone. Set won and lost to 0: the win rate has nothing to divide and reads "Not enough data", never 0%.',
    mock: { crm_leads: 40, whatsapp_leads: 6, won: 8, lost: 4, avg_quality: 54.3 },
    compute: (mock) => {
      const whatsapp = mock.whatsapp_leads < 0 ? null : { total: mock.whatsapp_leads };
      const closed = mock.won + mock.lost;
      const tiles = crmLeadsDashTiles({
        grand_total: mock.crm_leads + (whatsapp?.total ?? 0),
        whatsapp,
        totals: {
          total: mock.crm_leads,
          open: Math.max(mock.crm_leads - closed, 0),
          won: mock.won,
          lost: mock.lost,
          conversion_rate: mock.crm_leads > 0 ? mock.won / mock.crm_leads : null,
          win_rate: closed > 0 ? mock.won / closed : null,
          unassigned: 0,
          high_priority: 0,
          overdue_follow_ups: 0,
          qualified: 0,
          avg_quality_score: mock.avg_quality < 0 ? null : mock.avg_quality,
        },
      });
      return { Tiles: tiles.map((tile) => `${t(tile.labelKey)}: ${crmLeadsDashTileText(tile, t)}`) };
    },
  }),
  defineDemo<SlicesMock>({
    id: 'crm-leads-dashboard-slices',
    title: 'crm-leads-dashboard — a slice’s words and bar width',
    note:
      'Worded keys (OVERDUE, TODAY…) read in the reader’s language; __none reads "Not set" and __other "Others". Blank the group and put a source such as Instagram: it is shown as it is. Each bar is as wide as its share of the largest.',
    mock: {
      group: 'followUp',
      slices: [
        { key: 'OVERDUE', count: 3 },
        { key: 'TODAY', count: 2 },
        { key: 'UPCOMING', count: 9 },
        { key: '__none', count: 14 },
      ],
    },
    compute: (mock) => {
      const largest = crmLeadsDashLargest(mock.slices);
      const group = mock.group || undefined;
      return {
        Bars: mock.slices.map((slice) => {
          const words = crmLeadsDashSliceKey(slice.key, group);
          return `${words ? t(words) : slice.key}: ${slice.count} · ${crmLeadsDashBarWidth(slice.count, largest)}% wide`;
        }),
      };
    },
  }),
];
