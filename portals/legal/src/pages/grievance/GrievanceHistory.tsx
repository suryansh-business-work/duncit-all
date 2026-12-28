import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { GRIEVANCE_STATUS_LABEL, type GrievanceTicket } from '../../graphql/grievance';

interface Props {
  history: GrievanceTicket['history'];
  formatDateTime: (value: Date) => string;
}

/** What has happened to a grievance, newest first. Nothing on a grievance from before this was kept. */
export default function GrievanceHistory({ history, formatDateTime }: Readonly<Props>) {
  const { t } = useTranslation();
  if (history.length === 0) return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('legal.grievance.history')}
      </Typography>
      <Stack component="ol" spacing={1} aria-label={t('legal.grievance.history')} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {[...history].reverse().map((event) => (
          <li key={`${event.at}-${event.status}`}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {GRIEVANCE_STATUS_LABEL[event.status]}
            </Typography>
            {event.note && (
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {event.note}
              </Typography>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[event.by_name, formatDateTime(new Date(event.at))].filter(Boolean).join(' · ')}
            </Typography>
          </li>
        ))}
      </Stack>
    </Stack>
  );
}
