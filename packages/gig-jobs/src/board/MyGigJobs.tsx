import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { GIG_POST_PATH } from '@duncit/utils';
import GigScreenHeader from '../GigScreenHeader';
import { useGigSurface } from '../GigSurfaceProvider';
import GigJobList from './GigJobList';
import GigPostFab from './GigPostFab';
import { useMyGigs } from './usePagedGigs';

/** The viewer's own gig posts, open and closed — each opens to its interested freelancers. */
export default function MyGigJobs() {
  const { t } = useTranslation();
  const { go, back } = useGigSurface();
  const mine = useMyGigs();

  return (
    <Stack spacing={2} data-testid="my-gigs" sx={{ pb: 9 }}>
      <GigScreenHeader title={t('gigJobs.mine.title')} onBack={back} backLabel={t('gigJobs.board.back')} />
      <GigJobList
        rows={mine.rows}
        total={mine.total}
        loading={mine.loading}
        error={mine.error}
        emptyTitle={t('gigJobs.mine.empty')}
        onRetry={mine.retry}
        onMore={mine.more}
      />
      <GigPostFab onClick={() => go(GIG_POST_PATH)} />
    </Stack>
  );
}
