import { useMemo } from 'react';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { useCompetitorFormat, type CompetitorFormat } from '../format';
import RankedTable, { type RankedRow } from '../RankedTable';
import type { Ranked } from '../types';

/** The figures a score rests on. */
function figureColumns(t: Translate, { number, percent, change }: CompetitorFormat): DuncitColumn<RankedRow>[] {
  return [
    { field: 'metrics.followers', headerName: t('marketing.competitors.metric.followers'), type: 'number', width: 150, valueGetter: (row) => row.metrics.followers, cellRenderer: (row) => number(row.metrics.followers) },
    { field: 'metrics.followers_change_pct', headerName: t('marketing.competitors.metric.growth'), type: 'number', width: 200, valueGetter: (row) => row.metrics.followers_change_pct, cellRenderer: (row) => change(row.metrics.followers_change_pct) },
    { field: 'metrics.engagement_rate_pct', headerName: t('marketing.competitors.metric.engagementRate'), type: 'number', width: 210, valueGetter: (row) => row.metrics.engagement_rate_pct, cellRenderer: (row) => percent(row.metrics.engagement_rate_pct) },
    { field: 'metrics.posts_per_week', headerName: t('marketing.competitors.metric.postsPerWeek'), type: 'number', width: 160, valueGetter: (row) => row.metrics.posts_per_week, cellRenderer: (row) => number(row.metrics.posts_per_week) },
  ];
}

/** Duncit and every competitor of the business by score, with the figures the score rests on. */
export default function RankingTable({ rows }: Readonly<{ rows: readonly Ranked[] }>) {
  const { t } = useTranslation();
  const format = useCompetitorFormat();
  const between = useMemo(() => figureColumns(t, format), [t, format]);
  return <RankedTable tableId="marketing-competitor-ranking" label={t('marketing.competitors.dashboard.rankingTitle')} rows={rows} between={between} />;
}
