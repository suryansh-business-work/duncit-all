import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamPrediction } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { asCount, asShare, type Translate } from '../common/format';
import { BASIS_LABEL } from '../common/labels';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_PREDICTIONS } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamPrediction) => row.user_id;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamPrediction>> => [
  { field: 'user_id', headerName: t('analytics.clickstream.col.person'), type: 'text', flex: 1, minWidth: 180 },
  { field: 'churn_risk', headerName: t('analytics.clickstream.predictions.churn'), type: 'number', width: 120, cellRenderer: (row) => asShare(row.churn_risk) },
  { field: 'conversion_probability', headerName: t('analytics.clickstream.predictions.conversion'), type: 'number', width: 140, cellRenderer: (row) => asShare(row.conversion_probability) },
  { field: 'factors.idle_days', headerName: t('analytics.clickstream.predictions.idleDays'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.factors.idle_days) },
  { field: 'factors.frustration_events', headerName: t('analytics.clickstream.kpi.frustration'), type: 'number', width: 130, cellRenderer: (row) => asCount(row.factors.frustration_events) },
];

/** Heuristic churn risk and conversion likelihood — an INFERRED reading, labelled as one. */
export default function PredictionsTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_PREDICTIONS, { variables: { filter } });
  const predictions = data?.getClickstreamPredictions;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !predictions} error={error} onRetry={() => run(refetch(), 'PredictionsTab')} testId="clickstream-predictions">
      {predictions && (
        <Stack spacing={2} data-testid="clickstream-predictions">
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            <Chip color="warning" label={t(BASIS_LABEL[predictions.basis] ?? BASIS_LABEL.INFERRED)} data-testid="clickstream-predictions-basis" />
            <Chip variant="outlined" label={t('analytics.clickstream.predictions.method', { vars: { method: predictions.method } })} />
            <Chip variant="outlined" label={t('analytics.clickstream.predictions.scored', { vars: { count: asCount(predictions.members_scored) } })} />
          </Stack>
          <Alert severity="warning">{t('analytics.clickstream.predictions.heuristicNote')}</Alert>
          <SectionCard title={t('analytics.clickstream.predictions.atRisk')}>
            <RowsTable tableId="clickstream-predictions-risk" rows={predictions.at_risk} columns={cols} getRowId={(row) => row.user_id} searchOf={searchOf} ariaLabel={t('analytics.clickstream.predictions.atRisk')} />
          </SectionCard>
          <SectionCard title={t('analytics.clickstream.predictions.likely')}>
            <RowsTable tableId="clickstream-predictions-likely" rows={predictions.likely_to_convert} columns={cols} getRowId={(row) => row.user_id} searchOf={searchOf} ariaLabel={t('analytics.clickstream.predictions.likely')} />
          </SectionCard>
        </Stack>
      )}
    </QueryState>
  );
}
