import { Alert, LinearProgress, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { PostgresJob } from './queries';

/** The backup or copy that is being made, or how the last one ended. */
export default function PostgresJobNotice({ job }: Readonly<{ job: PostgresJob }>) {
  const { t } = useTranslation();
  const vars = { target: job.target, error: job.error ?? '' };
  const isBackup = job.kind === 'BACKUP';

  if (job.status === 'RUNNING') {
    return (
      <Alert severity="info" role="status">
        {isBackup ? t('tech.postgres.jobBackup', { vars }) : t('tech.postgres.jobClone', { vars })}
        <Typography variant="body2">{t('tech.postgres.jobHint')}</Typography>
        <LinearProgress sx={{ mt: 1 }} aria-label={t('tech.postgres.jobHint')} />
      </Alert>
    );
  }
  if (job.status === 'FAILED') {
    return <Alert severity="error">{isBackup ? t('tech.postgres.jobBackupFailed', { vars }) : t('tech.postgres.jobCloneFailed', { vars })}</Alert>;
  }
  return (
    <Alert severity="success" role="status">
      {isBackup ? t('tech.postgres.jobBackupDone', { vars }) : t('tech.postgres.jobCloneDone', { vars })}
    </Alert>
  );
}
