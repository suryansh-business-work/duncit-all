import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { Run } from '../../lib/types';
import DataBlock from './DataBlock';
import { isActive } from './useRun';

/** What a run was started with and what it brought back. */
export default function RunResult({ run }: Readonly<{ run: Run }>) {
  const { t } = useTranslation();
  const empty = !run.output_json || run.output_json === 'null';
  return (
    <Stack spacing={2}>
      {run.no_output ? <Alert severity="info">{t('workflows.run.noOutput')}</Alert> : null}
      {empty && isActive(run.status) ? <Typography variant="body2">{t('workflows.run.noOutputNow')}</Typography> : null}
      {run.message ? <Typography variant="body2">{run.message}</Typography> : null}
      <DataBlock label={t('workflows.run.output')} json={run.output_json} />
      {run.output_cut ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('workflows.run.cut')}
        </Typography>
      ) : null}
      <DataBlock label={t('workflows.run.inputs')} json={run.inputs_json} />
    </Stack>
  );
}
