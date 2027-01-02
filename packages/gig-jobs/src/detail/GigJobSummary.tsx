import { Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { gigEventTypeKey, gigPosterRoleKey, gigStatusKey, type GigJob } from '@duncit/utils';

/** What the gig is, in three lines: its kind and status, the title, and who posted it. */
export default function GigJobSummary({ job }: Readonly<{ job: GigJob }>) {
  const { t } = useTranslation();

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <Chip size="small" label={job.category_title} />
        <Chip size="small" label={t(gigEventTypeKey(job.event_type))} />
        <Chip size="small" label={t(gigStatusKey(job.status))} color={job.status === 'OPEN' ? 'success' : 'default'} />
      </Stack>
      <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
        {job.title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('gigJobs.card.postedBy', { vars: { name: job.poster_name, role: t(gigPosterRoleKey(job.poster_role)) } })}
      </Typography>
    </Stack>
  );
}
