import { useMemo } from 'react';
import { Stack } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { MetricCard } from '../../analytics-shared/AnalyticsLayout';
import BarBreakdownChart from '../../social-accounts-page/analytics/BarBreakdownChart';
import { CHART_ROWS, sliceName, type Slice } from './slices';

interface Figure {
  key: string;
  label: string;
}

export interface Measure<F extends Figure> {
  field: string;
  label: string;
  value: (figure: F) => number | null;
  /** How the table shows it; as a number unless it says otherwise. */
  text?: (figure: F) => string;
  /** Drawn as a bar too: up to three are. */
  charted?: boolean;
}

interface Props<F extends Figure> {
  id: string;
  slice: Slice;
  title: string;
  help: string;
  rows: readonly F[];
  /** Kept between renders. */
  measures: readonly Measure<F>[];
}

const getRowId = (row: Figure) => row.key;

function columnsOf<F extends Figure>(nameOf: (row: F) => string, title: string, measures: readonly Measure<F>[]): DuncitColumn<F>[] {
  return [
    { field: 'label', headerName: title, type: 'text', flex: 1, minWidth: 180, valueGetter: nameOf },
    ...measures.map(({ field, label, value, text }): DuncitColumn<F> => ({ field, headerName: label, type: 'number', width: 140, valueGetter: value, ...(text && { cellRenderer: text }) })),
  ];
}

/** One way the figures are split: the first rows as bars, all of them as numbers. */
export default function Breakdown<F extends Figure>({ id, slice, title, help, rows, measures }: Readonly<Props<F>>) {
  const { t } = useTranslation();
  const { columns, fetchRows } = useMemo(() => {
    const nameOf = (row: F) => sliceName(t, slice, row);
    const made = columnsOf(nameOf, title, measures);
    return { columns: made, fetchRows: clientTableFetch<F>(rows, nameOf, made) };
  }, [measures, rows, slice, t, title]);
  const shown = rows.slice(0, CHART_ROWS);
  const bars = measures.filter(({ charted }) => charted);

  return (
    <MetricCard title={title} help={help}>
      {rows.length === 0 ? (
        <EmptyState compact title={t('marketing.websiteExperience.analytics.none')} data-testid={`${id}-empty`} />
      ) : (
        <Stack spacing={2}>
          <BarBreakdownChart labels={shown.map((row) => sliceName(t, slice, row))} series={bars.map(({ label, value }) => ({ label, values: shown.map(value) }))} ariaLabel={title} testId={`${id}-chart`} />
          <DuncitTable<F> ariaLabel={title} tableId={id} columns={columns} fetchRows={fetchRows} getRowId={getRowId} emptyText={t('marketing.websiteExperience.analytics.none')} />
        </Stack>
      )}
    </MetricCard>
  );
}
