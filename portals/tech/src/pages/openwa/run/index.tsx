import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { useConfirm } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import EvidenceBanner from '../components/EvidenceBanner';
import JsonBlock from '../components/JsonBlock';
import { isRunnable } from '../capability-coverage/CoverageTable';
import { OPENWA_COVERAGE, OPENWA_READ, OPENWA_WRITE, type CapabilityRow, type EvidenceView } from '../queries';
import { useAction } from '../shared';
import RunCapabilityForm from './run-capability.form';
import type { RunCapabilityValues } from './run-capability.types';

const IMPLEMENTED = { filter: { status: 'IMPLEMENTED' } };

/** Tech › OpenWA › Run a capability: one registry capability with its arguments; writes reach real people. */
export default function OpenWaRunPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const confirm = useConfirm();
  const client = useApolloClient();
  const coverage = useQuery(OPENWA_COVERAGE, { variables: IMPLEMENTED, fetchPolicy: 'cache-and-network' });
  const [write] = useMutation(OPENWA_WRITE);
  const { run, pending } = useAction();
  const [answer, setAnswer] = useState<EvidenceView | null>(null);
  const rows = coverage.data?.openwaCoverage.rows.filter(isRunnable);

  const submit = async (values: RunCapabilityValues, row: CapabilityRow) => {
    const variables = { capability: row.op, input_json: values.input_json.trim() || undefined, reason: values.reason || undefined };
    if (row.access === 'READ') {
      const result = await run('run', () => client.query({ query: OPENWA_READ, variables, fetchPolicy: 'network-only' }), '');
      if (result?.data) setAnswer(result.data.openwaRead);
      return;
    }
    const ok = await confirm({
      title: t('openwa.run.confirmTitle', { vars: { op: row.op } }),
      message: t('openwa.run.confirmMessage'),
      confirmLabel: t('openwa.run.confirmRun'),
      destructive: row.access === 'DESTRUCTIVE',
    });
    if (!ok) return;
    const result = await run('run', () => write({ variables: { ...variables, reason: values.reason } }), '');
    if (result?.data) setAnswer(result.data.openwaWrite);
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('openwa.run.title')} subtitle={t('openwa.run.subtitle')} />
      <QueryGuard loading={coverage.loading && !rows} error={rows ? undefined : coverage.error} errorText={parseApiError(coverage.error)}>
        {rows ? <RunCapabilityForm rows={rows} initialOp={params.get('op') ?? ''} running={pending === 'run'} onSubmit={submit} /> : null}
      </QueryGuard>
      {answer ? (
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {t('openwa.run.answer')}
              </Typography>
              <EvidenceBanner evidence={answer} />
              <JsonBlock json={answer.data_json} label={t('openwa.run.data')} />
            </Stack>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
