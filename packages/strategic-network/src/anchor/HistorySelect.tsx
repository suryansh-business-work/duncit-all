import { MenuItem, TextField } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '../i18n';
import { STRATEGIC_RESEARCH_JOBS } from '../queries';
import type { JobRow } from '../types';

const LIMIT = 20;
const ALL = 'ALL';

interface Props {
  anchorId: string;
  value: string | null;
  onChange: (jobId: string | null) => void;
}

/** Show everything ever found around the centre, or only what one research found. */
export default function HistorySelect({ anchorId, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data } = useQuery<{ strategicResearchJobs: JobRow[] }>(STRATEGIC_RESEARCH_JOBS, {
    variables: { anchor_id: anchorId, limit: LIMIT },
    fetchPolicy: 'cache-and-network',
  });
  const jobs = data?.strategicResearchJobs ?? [];
  // Until the list has arrived the chosen research has no entry to show.
  const chosen = value && jobs.some((job) => job.id === value) ? value : ALL;
  return (
    <TextField
      select
      size="small"
      label={t('strategic.history.label')}
      value={chosen}
      onChange={(event) => onChange(event.target.value === ALL ? null : event.target.value)}
      sx={{ minWidth: (theme) => theme.spacing(32) }}
      data-testid="strategic-history"
    >
      <MenuItem value={ALL}>{t('strategic.history.all')}</MenuItem>
      {jobs.map((job) => (
        <MenuItem key={job.id} value={job.id}>
          {t('strategic.history.run', { vars: { date: formatDateTime(job.created_at), radius: job.config.radius_km } })}
        </MenuItem>
      ))}
    </TextField>
  );
}
