import { Alert, Box, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { useMutation } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { strategicPhaseLabel } from '@duncit/utils';
import { attempt } from '../attempt';
import { useTranslation, type Translate } from '../i18n';
import { CANCEL_STRATEGIC_RESEARCH, RETRY_STRATEGIC_RESEARCH } from '../queries';
import { ResearchStatusChip } from '../StrategicChips';
import type { Job } from '../types';

const statsOf = (t: Translate, stats: Job['stats']): Array<[string, number]> => [
  [t('strategic.progress.stats.discovered'), stats.discovered],
  [t('strategic.progress.stats.verified'), stats.verified],
  [t('strategic.progress.stats.duplicates'), stats.duplicates],
  [t('strategic.progress.stats.crmCreated'), stats.crm_created],
  [t('strategic.progress.stats.crmEnriched'), stats.crm_enriched],
  [t('strategic.progress.stats.pending'), stats.pending],
  [t('strategic.progress.stats.connections'), stats.connections],
  [t('strategic.progress.stats.outside'), stats.outside_radius],
  [t('strategic.progress.stats.unplaced'), stats.unconfirmed_location],
];

/** The bar, the step in hand and the time left while it runs. */
function Running({ job }: Readonly<{ job: Job }>) {
  const { t } = useTranslation();
  const left = typeof job.minutes_left === 'number' ? t('strategic.progress.minutesLeft', { count: job.minutes_left }) : t('strategic.progress.estimating');
  const phase = strategicPhaseLabel(t, job.phase);
  return (
    <Box>
      <LinearProgress variant="determinate" value={job.progress} aria-label={phase} />
      <Typography variant="body2" role="status" sx={{ mt: 0.75 }}>
        {`${phase}. ${left}`}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('strategic.progress.running')}
      </Typography>
    </Box>
  );
}

/** Every count, and what any source refused to give. */
function Findings({ job }: Readonly<{ job: Job }>) {
  const { t } = useTranslation();
  return (
    <>
      <Box component="dl" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 3, rowGap: 1, m: 0 }}>
        {statsOf(t, job.stats).map(([label, value]) => (
          <Box key={label}>
            <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
              {label}
            </Typography>
            <Typography component="dd" variant="subtitle1" sx={{ m: 0 }}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
      {job.notes.length > 0 ? (
        <Box component="details" data-testid="strategic-job-notes">
          <Typography component="summary" variant="body2" sx={{ cursor: 'pointer' }}>
            {`${t('strategic.progress.notes')} (${job.notes.length})`}
          </Typography>
          <Stack component="ul" sx={{ m: 0, pl: 2.5 }}>
            {job.notes.map((note) => (
              <Typography key={`${note.source}-${note.at}-${note.message}`} component="li" variant="body2">
                {`${note.source}: ${note.message}`}
              </Typography>
            ))}
          </Stack>
        </Box>
      ) : null}
    </>
  );
}

/** One research as it runs, and what came of it. It goes on at the server whether or not this is open. */
export default function ResearchProgress({ job, onChanged }: Readonly<{ job: Job; onChanged: () => void }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [cancel] = useMutation(CANCEL_STRATEGIC_RESEARCH);
  const [retry] = useMutation(RETRY_STRATEGIC_RESEARCH);
  const running = job.status === 'RUNNING';
  const stopped = job.status === 'FAILED' || job.status === 'CANCELLED';

  const act = async (work: () => Promise<unknown>) => {
    if (await attempt(work)) onChanged();
  };
  const stop = async () => {
    const sure = await confirm({
      title: t('strategic.progress.cancelTitle'),
      message: t('strategic.progress.cancelBody'),
      confirmLabel: t('strategic.progress.cancel'),
      cancelLabel: t('strategic.progress.keepGoing'),
      destructive: true,
    });
    if (sure) await act(() => cancel({ variables: { id: job.id } }));
  };

  return (
    <Card variant="outlined" data-testid="strategic-progress">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
            <Typography variant="subtitle1" component="h3">
              {t('strategic.progress.title')}
            </Typography>
            <ResearchStatusChip status={job.status} />
            <Box sx={{ flex: 1 }} />
            {running ? (
              <DuncitButton size="small" color="error" onClick={stop} data-testid="strategic-cancel">
                {t('strategic.progress.cancel')}
              </DuncitButton>
            ) : null}
            {stopped ? (
              <DuncitButton size="small" variant="outlined" onClick={() => act(() => retry({ variables: { id: job.id } }))} data-testid="strategic-retry">
                {t('strategic.progress.retry')}
              </DuncitButton>
            ) : null}
          </Stack>
          {running ? <Running job={job} /> : null}
          {job.status === 'FAILED' ? <Alert severity="error">{t('strategic.progress.failed', { vars: { reason: job.error_message } })}</Alert> : null}
          {job.status === 'CANCELLED' ? <Alert severity="info">{t('strategic.progress.cancelled')}</Alert> : null}
          <Findings job={job} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {[
              job.scheduled ? t('strategic.progress.scheduled') : t('strategic.progress.requestedBy', { vars: { name: job.requested_by } }),
              t('strategic.progress.cost', { vars: { cost: job.ai_cost_usd.toFixed(2), tokens: job.ai_tokens } }),
              t('strategic.progress.limits'),
            ].join(' · ')}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
