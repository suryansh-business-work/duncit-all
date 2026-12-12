import { Grid, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import type { JobPostDetail } from '../queries';

/** How the job is doing: who saw it and who applied. */
export default function JobStats({ job }: Readonly<{ job: JobPostDetail }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const stats = [
    ['websiteApp.careers.colViews', job.view_count],
    ['websiteApp.careers.colUniqueViews', job.unique_view_count],
    ['websiteApp.careers.colApplications', job.applications],
    ['websiteApp.careers.colApplicants', job.applicants],
    ['websiteApp.careers.colNew', job.new_applications],
  ] as const;

  return (
    <>
      <Grid container spacing={1.5} sx={{ maxWidth: 880 }}>
        {stats.map(([key, value]) => (
          <Grid key={key} size={{ xs: 6, sm: 4, md: 'grow' }}>
            <StatCard label={t(key)} value={value} />
          </Grid>
        ))}
      </Grid>
      {job.last_viewed_at && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('websiteApp.careers.lastViewed', { vars: { when: formatDateTime(job.last_viewed_at) } })}
        </Typography>
      )}
    </>
  );
}
