import { Stack, Typography } from '@mui/material';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import Breakdown from './Breakdown';
import Counters from './Counters';
import ImproveIdeas from './ImproveIdeas';
import RatingCards from './RatingCards';
import Themes from './Themes';

interface Props {
  venueId: string;
  board: Dashboard;
  ai: boolean;
}

/** The period's figures: the two ratings apart, the review-link counters and complaints, then what the Duncit feedback says. */
export default function OverviewFigures({ venueId, board, ai }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const { feedback } = board;
  return (
    <Stack spacing={2}>
      <RatingCards feedback={feedback} google={board.google} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('venueReputation.overview.separate')}
      </Typography>
      <Counters links={board.links} complaints={feedback.complaints} />
      {feedback.count > 0 ? (
        <>
          <Breakdown feedback={feedback} />
          <Themes feedback={feedback} />
        </>
      ) : (
        <Typography variant="body2" data-testid="reputation-overview-empty">
          {t('venueReputation.overview.empty')}
        </Typography>
      )}
      {ai ? <ImproveIdeas venueId={venueId} saved={board.ai_insight ?? null} /> : null}
    </Stack>
  );
}
