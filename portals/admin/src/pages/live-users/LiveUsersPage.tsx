import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Tooltip } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import TvIcon from '@mui/icons-material/Tv';
import { DuncitIconButton } from '@duncit/buttons';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import LiveBoard from './LiveBoard';
import ScreenActions from './ScreenActions';
import ShareLinkDialog from './share/ShareLinkDialog';
import { useLiveFilter, withSearch } from './liveFilter';
import { useCopyLink } from './useCopyLink';
import { useLiveDashboard } from './useLiveDashboard';

export const TV_PATH = '/tv/users';

/** The TV screen's address for the filters on screen. */
export const tvUrl = (search: string) => `${globalThis.location.origin}${withSearch(TV_PATH, search)}`;

/**
 * User Management › Real-Time Dashboard: registrations by platform and city,
 * people active now and store downloads, updating on the server's signal.
 * "Share link" makes a short link others can open (signed in, with a password,
 * or by anyone); the copy, new-tab and full-screen buttons open the TV screen.
 */
export default function LiveUsersPage() {
  const { t } = useTranslation();
  const { filter, setFilter, search } = useLiveFilter();
  const reading = useLiveDashboard(filter);
  const { copy, feedback } = useCopyLink();
  const [sharing, setSharing] = useState(false);

  const actions = (
    <ScreenActions url={tvUrl(search)} onCopy={copy}>
      <Tooltip title={t('admin.liveUsers.actions.share')}>
        <DuncitIconButton aria-label={t('admin.liveUsers.actions.share')} onClick={() => setSharing(true)} data-testid="live-action-share">
          <LinkIcon />
        </DuncitIconButton>
      </Tooltip>
      <Tooltip title={t('admin.liveUsers.actions.tv')}>
        <DuncitIconButton aria-label={t('admin.liveUsers.actions.tv')} component={RouterLink} to={withSearch(TV_PATH, search)} data-testid="live-action-tv">
          <TvIcon />
        </DuncitIconButton>
      </Tooltip>
    </ScreenActions>
  );

  return (
    <PageErrorBoundary>
      <>
        <Box sx={{ p: { xs: 2, md: 3 } }} data-testid="live-users-page">
          <PageHeader title={t('admin.liveUsers.title')} subtitle={t('admin.liveUsers.subtitle')} actions={actions} />
          <LiveBoard reading={reading} filter={filter} onFilterChange={setFilter} />
        </Box>
        <ShareLinkDialog open={sharing} onClose={() => setSharing(false)} filter={filter} onCopy={copy} />
        {feedback}
      </>
    </PageErrorBoundary>
  );
}
