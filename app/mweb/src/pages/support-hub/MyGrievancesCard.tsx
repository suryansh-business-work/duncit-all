import { Paper, Stack, Typography } from '@mui/material';
import { grievanceStatusCopy } from '@duncit/i18n';
import { isGrievanceOpen, type TrackedGrievance } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** The signed-in person's own grievances: where each one stands, by when, and what was decided. */
export default function MyGrievancesCard({ grievances }: Readonly<{ grievances: TrackedGrievance[] }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const statuses = grievanceStatusCopy(t);

  if (grievances.length === 0) return null;

  return (
    <Paper data-testid="my-grievances" sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>
        {t('grievance.mineTitle')}
      </Typography>
      <Stack spacing={2} sx={RISE_CHILDREN_SX}>
        {grievances.map((row) => (
          <Stack key={row.grievance_no} data-testid={`my-grievance-${row.grievance_no}`} spacing={0.25}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {statuses[row.status]}
            </Typography>
            <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
              {row.subject}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('grievance.raisedOn', { vars: { number: row.grievance_no, date: formatDate(row.created_at) } })}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
              {isGrievanceOpen(row.status)
                ? t('grievance.decideBy', { vars: { date: formatDate(row.redress_due_at) } })
                : row.resolution}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}
