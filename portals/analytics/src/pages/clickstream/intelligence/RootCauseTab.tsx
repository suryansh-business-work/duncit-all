import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamRootCauseFactor } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { SectionCard, useDebouncedValue } from '@duncit/ui';
import { asCount, asDecimal, asShare, type Translate } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_ROOT_CAUSE } from './queries';

const searchOf = (row: ClickstreamRootCauseFactor) => `${row.dimension} ${row.value}`;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamRootCauseFactor>> => [
  { field: 'dimension', headerName: t('analytics.clickstream.rootCause.dimension'), type: 'text', width: 150 },
  { field: 'value', headerName: t('analytics.clickstream.rootCause.value'), type: 'text', flex: 1, minWidth: 150 },
  { field: 'failures', headerName: t('analytics.clickstream.rootCause.failures'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.failures) },
  { field: 'failure_share', headerName: t('analytics.clickstream.rootCause.failureShare'), type: 'number', width: 140, cellRenderer: (row) => asShare(row.failure_share) },
  { field: 'baseline_share', headerName: t('analytics.clickstream.rootCause.baselineShare'), type: 'number', width: 140, cellRenderer: (row) => asShare(row.baseline_share) },
  { field: 'lift', headerName: t('analytics.clickstream.rootCause.lift'), type: 'number', width: 100, cellRenderer: (row) => asDecimal(row.lift) },
  { field: 'confidence', headerName: t('analytics.clickstream.ux.confidence'), type: 'number', width: 120, cellRenderer: (row) => asShare(row.confidence) },
];

function Lines({ items, label }: Readonly<{ items: readonly string[]; label: string }>) {
  return (
    <List dense aria-label={label}>
      {items.map((item) => (
        <ListItem key={item} disableGutters>
          <ListItemText primary={item} />
        </ListItem>
      ))}
    </List>
  );
}

/** What failing sessions have in common more than the rest — statistics first, an AI reading only while its switch is on. */
export default function RootCauseTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const [eventName, setEventName] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const event = useDebouncedValue(eventName.trim(), 400);
  const code = useDebouncedValue(errorCode.trim(), 400);
  const { data, loading, error } = useQuery(CLICKSTREAM_ROOT_CAUSE, { variables: { filter, event_name: event || null, error_code: code || null } });
  const analysis = data?.getClickstreamRootCauseAnalysis;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <Stack spacing={2} data-testid="clickstream-root-cause">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <TextField size="small" label={t('analytics.clickstream.col.event')} value={eventName} onChange={(e) => setEventName(e.target.value)} />
        <TextField size="small" label={t('analytics.clickstream.col.errorCode')} value={errorCode} onChange={(e) => setErrorCode(e.target.value)} />
      </Stack>
      <Alert severity="info">{t('analytics.clickstream.insights.associationNote')}</Alert>
      <QueryState loading={loading && !analysis} error={error} testId="clickstream-root-cause-result">
        {analysis && (
          <Stack spacing={2}>
            <KpiGrid
              testId="clickstream-root-cause-kpis"
              tiles={[
                { id: 'failures', label: t('analytics.clickstream.rootCause.failures'), value: asCount(analysis.failures) },
                { id: 'sampled', label: t('analytics.clickstream.rootCause.sampled'), value: asCount(analysis.sampled_failures) },
              ]}
            />
            {analysis.note && <Typography variant="body2">{analysis.note}</Typography>}
            <SectionCard title={t('analytics.clickstream.rootCause.factors')}>
              <RowsTable tableId="clickstream-root-cause-factors" rows={analysis.factors} columns={cols} getRowId={(row) => `${row.dimension}|${row.value}`} searchOf={searchOf} ariaLabel={t('analytics.clickstream.rootCause.factors')} />
            </SectionCard>
            <SectionCard title={t('analytics.clickstream.rootCause.trails')}>
              <Lines items={analysis.preceding_steps.map((trail) => `${trail.trail} (${asCount(trail.count)})`)} label={t('analytics.clickstream.rootCause.trails')} />
            </SectionCard>
            {analysis.ai && (
              <SectionCard title={t('analytics.clickstream.rootCause.ai')} subtitle={t('analytics.clickstream.basis.inferred')}>
                <Stack spacing={1} data-testid="clickstream-root-cause-ai">
                  <Typography variant="body2">{analysis.ai.summary}</Typography>
                  <Typography variant="subtitle2">{t('analytics.clickstream.rootCause.hypotheses')}</Typography>
                  <Lines items={analysis.ai.hypotheses} label={t('analytics.clickstream.rootCause.hypotheses')} />
                  <Typography variant="subtitle2">{t('analytics.clickstream.rootCause.nextSteps')}</Typography>
                  <Lines items={analysis.ai.next_steps} label={t('analytics.clickstream.rootCause.nextSteps')} />
                </Stack>
              </SectionCard>
            )}
          </Stack>
        )}
      </QueryState>
    </Stack>
  );
}
