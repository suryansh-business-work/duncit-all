import { useMemo } from 'react';
import { Text, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import { crmIsoWeekMonday, crmSumCounts, type CrmCountRow } from '@duncit/utils';

import { BarRows } from '@/components/BarRows';
import { LocalTable } from '@/components/list-controls';
import { useTranslation } from '@/hooks/useTranslation';
import type { Analytics } from './analytics.types';
import { countFields, scoreText, trendFields } from './analyticsFields';
import { ChartCard } from './ChartCard';
import { InfoRow } from './InfoRow';
import { ScoreTrendChart, type TrendRow } from './ScoreTrendChart';

/** The Monday a week starts on, in the platform's date format; the raw value when it is not an ISO week. */
const weekLabel = (week: string) => {
  const monday = crmIsoWeekMonday(week);
  return monday ? formatDate(monday) || week : week;
};

const searchCount = (row: CrmCountRow) => row.label;
const searchTrend = (row: TrendRow) => `${row.week} ${weekLabel(row.week)}`;

interface CountChartProps {
  /** The portal table's id. */
  id: string;
  rows: readonly CrmCountRow[];
  title: string;
  hint: string;
  /** What each bar is (a score range, a classification). */
  labelHeader: string;
  summary: string;
  testID: string;
}

/** Lead counts per score band or classification, as bars or as a table. */
function CountChart({
  id,
  rows,
  title,
  hint,
  labelHeader,
  summary,
  testID,
}: Readonly<CountChartProps>) {
  const { t } = useTranslation();
  const fields = useMemo(() => countFields(t, labelHeader), [t, labelHeader]);
  const empty = t('crm.leadQualityAnalytics.noScores');
  const pairOf = (row: CrmCountRow) =>
    t('crm.leadQualityAnalytics.countPair', { vars: { label: row.label, count: row.count } });
  return (
    <ChartCard
      title={title}
      hint={hint}
      chart={
        <YStack gap="$2" aria-label={summary}>
          <BarRows
            empty={empty}
            rows={rows.map((row) => ({
              key: row.key,
              label: row.label,
              segments: [{ key: 'count', value: row.count, color: '$accentText' }],
              description: pairOf(row),
            }))}
          />
        </YStack>
      }
      table={
        <LocalTable
          id={id}
          label={title}
          rows={rows}
          fields={fields}
          searchOf={searchCount}
          empty={empty}
          renderRow={(row) => (
            <InfoRow
              key={row.key}
              title={row.label}
              value={String(row.count)}
              testID={`${testID}-row-${row.key}`}
            />
          )}
          testID={`${testID}-table`}
        />
      }
      testID={testID}
    />
  );
}

/** The weekly average score, as a line on a 0 to 100 axis or as a table. */
function TrendChart({ rows }: Readonly<{ rows: readonly TrendRow[] }>) {
  const { t } = useTranslation();
  const fields = useMemo(() => trendFields(t), [t]);
  const title = t('crm.leadQualityAnalytics.trendTitle');
  const empty = t('crm.leadQualityAnalytics.noTrend');
  const values = rows.map((row) =>
    t('crm.leadQualityAnalytics.weekPair', {
      vars: {
        week: weekLabel(row.week),
        score: scoreText(t, row.average_score),
        leads: row.leads,
      },
    }),
  );
  const summary = t('crm.leadQualityAnalytics.trendSummary', {
    vars: { values: values.join('; ') },
  });
  return (
    <ChartCard
      title={title}
      hint={t('crm.leadQualityAnalytics.trendHint')}
      chart={
        rows.length === 0 ? (
          <Text color="$muted" paddingVertical="$3" textAlign="center">
            {empty}
          </Text>
        ) : (
          <ScoreTrendChart rows={rows} weekLabel={weekLabel} summary={summary} />
        )
      }
      table={
        <LocalTable
          id="crm-lead-quality-trend"
          label={title}
          rows={rows}
          fields={fields}
          values={{
            week: (row) => weekLabel(row.week),
            average_score: (row) => scoreText(t, row.average_score),
          }}
          searchOf={searchTrend}
          empty={empty}
          renderRow={(row) => (
            <InfoRow
              key={row.week}
              title={weekLabel(row.week)}
              details={[t('crm.leadQualityAnalytics.leadsCount', { count: row.leads })]}
              value={scoreText(t, row.average_score)}
              testID={`trend-row-${row.week}`}
            />
          )}
          testID="trend-table"
        />
      }
      testID="chart-trend"
    />
  );
}

/**
 * The score distribution, the classification counts and the weekly trend,
 * summed across the lead types shown — each a chart with a table of its
 * numbers behind it, as the portal's.
 */
export function QualityCharts({ data }: Readonly<{ data: Analytics }>) {
  const { t } = useTranslation();
  const distribution = useMemo(
    () => crmSumCounts(data.by_type.map((s) => s.distribution)),
    [data.by_type],
  );
  const classifications = useMemo(
    () => crmSumCounts(data.by_type.map((s) => s.classifications)),
    [data.by_type],
  );
  const pairs = (rows: readonly CrmCountRow[]) =>
    rows
      .map((row) =>
        t('crm.leadQualityAnalytics.countPair', { vars: { label: row.label, count: row.count } }),
      )
      .join(', ');
  return (
    <>
      <CountChart
        id="crm-lead-quality-distribution"
        rows={distribution}
        title={t('crm.leadQualityAnalytics.distributionTitle')}
        hint={t('crm.leadQualityAnalytics.distributionHint')}
        labelHeader={t('crm.leadQualityAnalytics.scoreRange')}
        summary={t('crm.leadQualityAnalytics.distributionSummary', {
          vars: { values: pairs(distribution) },
        })}
        testID="chart-distribution"
      />
      <CountChart
        id="crm-lead-quality-classifications"
        rows={classifications}
        title={t('crm.leadQualityAnalytics.classificationsTitle')}
        hint={t('crm.leadQualityAnalytics.classificationsHint')}
        labelHeader={t('crm.leadQualityAnalytics.classification')}
        summary={t('crm.leadQualityAnalytics.classificationsSummary', {
          vars: { values: pairs(classifications) },
        })}
        testID="chart-classifications"
      />
      <TrendChart rows={data.trend} />
    </>
  );
}
