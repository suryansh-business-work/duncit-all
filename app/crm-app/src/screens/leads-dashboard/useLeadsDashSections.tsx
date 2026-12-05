import { useMemo, type ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { crmLeadsDashTileText, crmLeadsDashTiles, type CrmLeadsDashSection } from '@duncit/utils';

import { BarChartCard, type BarRow } from '@/components/BarChartCard';
import { Card } from '@/components/Card';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { CsvSection } from '@/features/dashboard/dashboardCsv';
import {
  BAND,
  FOLLOW_UP,
  PRIORITY,
  TYPE_COLOUR,
  WA_STAGE,
  contactRows,
  sliceRows,
  stageRows,
  trendRows,
  typeRows,
} from '@/features/leads-dashboard/dashboardRows';
import {
  ownerStatRows,
  statBars,
  typeStatRows,
  type StatRow,
} from '@/features/leads-dashboard/dashboardTables';
import type { LeadsDashboardData } from '@/features/leads-dashboard/useLeadsDashboard';
import { useTranslation } from '@/hooks/useTranslation';
import { FunnelTiles } from '../leads-funnel/FunnelTiles';
import { StatList } from './StatList';

export interface LeadsDashSection {
  title: string;
  body: ReactNode;
  csv: CsvSection;
}

/** The dashboard's sections under the ids the shared layout (and a saved arrangement) uses. */
export function useLeadsDashSections(
  dashboard: LeadsDashboardData,
): Record<CrmLeadsDashSection, LeadsDashSection> {
  const { t } = useTranslation();
  return useMemo(() => {
    const empty = t('crmLeadsDash.empty');
    const names = { count: '' };
    const typeNames = Object.fromEntries(
      Object.keys(TYPE_COLOUR).map((key) => [key, t(`crmLeadsDash.type.${key}`)]),
    );
    const chart = (
      id: string,
      titleKey: string,
      rows: BarRow[],
      caption = '',
      legend = false,
    ): LeadsDashSection => {
      const title = t(`crmLeadsDash.section.${titleKey}`);
      const keys = legend
        ? [...new Set(rows.flatMap((row) => row.segments.map((part) => part.key)))]
        : [];
      return {
        title,
        csv: { title, bars: rows, names: legend ? typeNames : names },
        body: (
          <BarChartCard
            title={title}
            caption={caption}
            rows={rows}
            legend={
              legend
                ? keys.map((key) => ({
                    label: typeNames[key] ?? key,
                    color: TYPE_COLOUR[key] ?? '$muted',
                  }))
                : undefined
            }
            empty={empty}
            testID={`dash-${id}`}
          />
        ),
      };
    };
    const table = (
      id: string,
      titleKey: string,
      rows: StatRow[],
      emptyText: string,
    ): LeadsDashSection => {
      const title = t(`crmLeadsDash.section.${titleKey}`);
      const columns = Object.fromEntries(
        (rows[0]?.stats ?? []).map((stat) => [stat.key, stat.label]),
      );
      return {
        title,
        csv: { title, bars: statBars(rows), names: columns },
        body: (
          <Card title={title}>
            <StatList rows={rows} empty={emptyText} testID={`dash-${id}`} />
          </Card>
        ),
      };
    };
    const tiles = crmLeadsDashTiles(dashboard).map((tile) => ({
      key: tile.key,
      label: t(tile.labelKey),
      value: crmLeadsDashTileText(tile, t),
      hint: tile.key === 'grandTotal' ? t('crmLeadsDash.tile.grandTotalHint') : undefined,
    }));
    const wa = dashboard.whatsapp;
    const waRows = wa ? sliceRows(t, wa.by_stage, WA_STAGE, 'waStage') : [];
    const whatsapp = chart('whatsapp', 'whatsapp', waRows);
    const tilesTitle = t('crmLeadsDash.title');
    return {
      tiles: {
        title: tilesTitle,
        csv: { title: tilesTitle, kpis: tiles },
        body: <FunnelTiles tiles={tiles} />,
      },
      trend: chart(
        'trend',
        'trend',
        trendRows(t, dashboard),
        t(`crmLeadsDash.bucket.${dashboard.trend_bucket}`),
        true,
      ),
      'by-type': chart('by-type', 'byType', typeRows(t, dashboard)),
      stages: chart('stages', 'stages', stageRows(dashboard)),
      priorities: chart('priorities', 'priorities', sliceRows(t, dashboard.priorities, PRIORITY)),
      quality: chart('quality', 'quality', sliceRows(t, dashboard.quality_bands, BAND, 'band')),
      sources: chart('sources', 'sources', sliceRows(t, dashboard.sources, '$secondary')),
      cities: chart('cities', 'cities', sliceRows(t, dashboard.cities, '$info')),
      'follow-ups': chart(
        'follow-ups',
        'followUps',
        sliceRows(t, dashboard.follow_ups, FOLLOW_UP, 'followUp'),
      ),
      ages: chart('ages', 'ages', sliceRows(t, dashboard.ages, '$primary', 'age')),
      contact: chart('contact', 'contact', contactRows(t, dashboard)),
      whatsapp: {
        ...whatsapp,
        body: wa ? (
          <YStack gap="$1">
            <Text color="$muted" fontSize="$2" testID="dash-whatsapp-replied">
              {t('crmLeadsDash.replied', { count: wa.replied, vars: { count: wa.replied } })}
            </Text>
            {whatsapp.body}
          </YStack>
        ) : (
          <StatusBox
            tone="info"
            message={t('crmLeadsDash.whatsappLeftOut')}
            testID="dash-whatsapp-left-out"
          />
        ),
      },
      'types-table': table('types-table', 'byType', typeStatRows(t, dashboard), empty),
      owners: table('owners', 'owners', ownerStatRows(t, dashboard), t('crmLeadsDash.noOwners')),
    };
  }, [dashboard, t]);
}
