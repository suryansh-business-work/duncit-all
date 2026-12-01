import { useMemo } from 'react';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { ScoreChip } from '../bits';
import { DIMENSION_LABEL } from '../copy';
import RankedTable, { type RankedRow } from '../RankedTable';
import type { Comparison, Dimension, WeightRow } from '../types';

const scoreOf = (row: RankedRow, key: Dimension): number | null => row.by[key] ?? null;

/** One column to each dimension that counts, with the weight it carries in this business. */
const dimensionColumns = (t: Translate, weights: readonly WeightRow[]): DuncitColumn<RankedRow>[] =>
  weights
    .filter(({ weight }) => weight > 0)
    .map(
      ({ key, weight }): DuncitColumn<RankedRow> => ({
        field: `by.${key}`,
        headerName: t('marketing.competitors.analysis.dimensionWeight', { vars: { name: t(DIMENSION_LABEL[key]), weight: String(weight) } }),
        type: 'number',
        width: 190,
        valueGetter: (row) => scoreOf(row, key),
        cellRenderer: (row) => <ScoreChip score={scoreOf(row, key)} />,
      }),
    );

/** Duncit and every competitor, dimension by dimension. */
export default function ScoreMatrix({ comparison }: Readonly<{ comparison: Comparison }>) {
  const { t } = useTranslation();
  const { subjects, weights } = comparison;
  const between = useMemo(() => dimensionColumns(t, weights), [t, weights]);
  return <RankedTable tableId="marketing-competitor-matrix" label={t('marketing.competitors.analysis.matrixTitle')} rows={subjects} between={between} />;
}
