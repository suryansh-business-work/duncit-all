import { Alert, Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation, type Translate } from '@duncit/shell';
import { waPercent } from '@duncit/utils';
import type { WaAiJobView } from '../waOps.gql';
import type { useAiTagging } from './useAiTagging';

type Result = { severity: 'success' | 'error' | 'info'; text: string };

/** How a job ended, in words. */
function resultOf(t: Translate, job: WaAiJobView): Result {
  if (job.status === 'DONE') return { severity: 'success', text: t('crmWaGen.aiJob.done', { count: job.tagged }) };
  if (job.status === 'CANCELLED') return { severity: 'info', text: t('crmWaGen.aiJob.cancelled') };
  const text = job.error ? t('crmWaGen.aiJob.failed', { vars: { error: job.error } }) : t('crmWaGen.aiJob.failedNoReason');
  return { severity: 'error', text };
}

/** AI tagging as it runs (progress and a stop button), and how it ended. */
export default function WaAiTaggingBar({ tagging }: Readonly<{ tagging: ReturnType<typeof useAiTagging> }>) {
  const { t } = useTranslation();
  const { job, finished, saving, error, cancel, clear } = tagging;
  if (error) {
    return (
      <Alert severity="error" onClose={clear}>
        {error}
      </Alert>
    );
  }
  if (job) {
    const title = job.mode === 'GROUPS' ? t('crmWaGen.aiJob.groups') : t('crmWaGen.aiJob.leads');
    const progress = t('crmWaGen.aiJob.progress', { vars: { processed: job.processed, total: job.total, tagged: job.tagged } });
    return (
      <Paper variant="outlined" sx={{ p: 1.5 }} role="status" data-testid="wa-ai-job">
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <AutoAwesomeIcon color="primary" />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {title}
            </Typography>
            <LinearProgress
              variant={job.total > 0 ? 'determinate' : 'indeterminate'}
              value={waPercent(job.processed, job.total)}
              aria-label={title}
              sx={{ borderRadius: 1, my: 0.5 }}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {job.total > 0 ? progress : t('crmWaGen.aiJob.starting')}
            </Typography>
          </Box>
          <DuncitButton size="small" color="error" loading={saving} onClick={() => fireAndForget(cancel(), logs.portal.crm, 'WaAiTagging', 'cancel')}>
            {t('crmWaGen.aiJob.cancel')}
          </DuncitButton>
        </Stack>
      </Paper>
    );
  }
  if (!finished) return null;
  const result = resultOf(t, finished);
  return (
    <Alert severity={result.severity} onClose={clear}>
      {result.text}
    </Alert>
  );
}
