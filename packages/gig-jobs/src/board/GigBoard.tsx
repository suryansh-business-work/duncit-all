import { useCallback, useMemo, useState } from 'react';
import { IconButton, Stack, Typography } from '@mui/material';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { GIG_POST_PATH, MY_GIGS_PATH, canPostGigs, gigBoardFilter, type GigJobFilter } from '@duncit/utils';
import GigScreenHeader from '../GigScreenHeader';
import { useGigSurface } from '../GigSurfaceProvider';
import { useGigContext } from '../useGigContext';
import GigFilters from './GigFilters';
import GigFreelancerBanner from './GigFreelancerBanner';
import GigJobList from './GigJobList';
import GigPostFab from './GigPostFab';
import { useGigCities } from './useGigCities';
import { useGigBoard } from './usePagedGigs';

/**
 * The Gig Jobs board: every open gig, newest first, for anyone signed in.
 * Posting is for hosts, venue owners and brand owners; showing interest is for
 * freelancers, who join from Earn with Duncit.
 */
export default function GigBoard() {
  const { t } = useTranslation();
  const { go, back, openFreelancerProfile, selectedLocationId } = useGigSurface();
  const { categories, viewer } = useGigContext();
  const cities = useGigCities();
  // Null until the viewer touches a filter: the board follows the selected city.
  const [picked, setPicked] = useState<GigJobFilter | null>(null);
  const filter = useMemo(() => gigBoardFilter(picked, selectedLocationId), [picked, selectedLocationId]);
  const onFilter = useCallback((next: GigJobFilter) => setPicked(next), []);
  const board = useGigBoard(filter);
  const canPost = canPostGigs(viewer);
  const city = cities.find((item) => item.id === filter.location_id)?.name;

  const actions = (
    <>
      {canPost && (
        <DuncitButton onClick={() => go(MY_GIGS_PATH)} data-testid="gig-my-posts">
          {t('gigJobs.board.myPosts')}
        </DuncitButton>
      )}
      {viewer?.is_freelancer && (
        <IconButton aria-label={t('gigJobs.board.myProfile')} onClick={openFreelancerProfile}>
          <BadgeOutlinedIcon />
        </IconButton>
      )}
    </>
  );

  return (
    // The room under the list keeps its last card clear of the floating button.
    <Stack spacing={2} data-testid="gig-board" sx={{ pb: canPost ? 9 : 0 }}>
      <GigScreenHeader
        title={t('gigJobs.board.title')}
        info={t('gigJobs.board.subtitle')}
        onBack={back}
        backLabel={t('gigJobs.board.back')}
        action={actions}
      />

      <GigFilters categories={categories} cities={cities} value={filter} onChange={onFilter} />

      {viewer && !viewer.is_freelancer && <GigFreelancerBanner onJoin={openFreelancerProfile} />}

      {board.total > 0 && (
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }} data-testid="gig-count">
          {city
            ? t('gigJobs.board.openCountIn', { count: board.total, vars: { city } })
            : t('gigJobs.board.openCount', { count: board.total })}
        </Typography>
      )}

      <GigJobList
        rows={board.rows}
        total={board.total}
        loading={board.loading}
        error={board.error}
        emptyTitle={t('gigJobs.board.empty')}
        emptyHint={t('gigJobs.board.emptyHint')}
        onRetry={board.retry}
        onMore={board.more}
      />

      {canPost && <GigPostFab onClick={() => go(GIG_POST_PATH)} />}
    </Stack>
  );
}
