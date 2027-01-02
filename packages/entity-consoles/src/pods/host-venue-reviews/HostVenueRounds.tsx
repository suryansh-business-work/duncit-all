import { List, ListItem, ListItemText, Typography } from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import { useTranslation } from '@duncit/shell';
import SectionCard from '../../venues/detail/SectionCard';
import { fmtWhen } from '../monitoring/queries';
import type { HostVenueReviewRound } from './queries';
import { reasonNames } from './reasons';
import { statusLabels } from './values';

/** Every earlier decision, so a reviewer sees what the host was already asked for. */
export default function HostVenueRounds({ rounds }: Readonly<{ rounds: HostVenueReviewRound[] }>) {
  const { t } = useTranslation();
  if (rounds.length === 0) return null;
  return (
    <SectionCard icon={<HistoryIcon color="primary" />} title={t('admin.hostVenueReviews.history')}>
      <List dense disablePadding data-testid="host-venue-rounds">
        {rounds.map((round) => (
          <ListItem key={round.decided_at} disableGutters alignItems="flex-start">
            <ListItemText
              primary={t('admin.hostVenueReviews.decidedBy', {
                vars: {
                  status: statusLabels(t)[round.status],
                  name: round.decided_by_name || '—',
                  when: fmtWhen(round.decided_at),
                },
              })}
              secondary={
                <>
                  <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                    {[round.venue_name, round.venue_address].filter(Boolean).join(', ')}
                  </Typography>
                  {round.reason_codes.length > 0 ? (
                    <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                      {reasonNames(round.reason_codes, t)}
                    </Typography>
                  ) : null}
                  {round.note ? (
                    <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                      {round.note}
                    </Typography>
                  ) : null}
                </>
              }
            />
          </ListItem>
        ))}
      </List>
    </SectionCard>
  );
}
