import { Link as RouterLink } from 'react-router';
import { Box, Tooltip } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitIconButton } from '@duncit/buttons';
import { PageErrorBoundary, useTranslation, useWakeLock } from '@duncit/shell';
import LiveBoard from './LiveBoard';
import ScreenActions from './ScreenActions';
import { useLiveFilter, withSearch } from './liveFilter';
import { useCopyLink } from './useCopyLink';
import { useLiveDashboard } from './useLiveDashboard';

/** The console page's address for the filters on screen. */
const consolePath = (search: string) => withSearch('/users/realtime', search);

/**
 * /tv/users — the dashboard for the office TV: no sidebar or navigation, one
 * screen with no scrolling, large type, the screen kept awake. Signed in like
 * the console (the TV stays signed in); the filters ride in the address.
 */
export default function LiveUsersTvPage() {
  const { t } = useTranslation();
  const { filter, setFilter, search } = useLiveFilter();
  const reading = useLiveDashboard(filter);
  const { copy, feedback } = useCopyLink();
  useWakeLock();

  return (
    <PageErrorBoundary>
      <>
        <Box component="main" sx={{ height: '100dvh', overflow: 'hidden', bgcolor: 'background.default', p: { xs: 1.5, md: 2, xl: 3 } }} data-testid="live-tv-page">
          <LiveBoard
            tv
            reading={reading}
            filter={filter}
            onFilterChange={setFilter}
            actions={
              <ScreenActions url={globalThis.location.href} onCopy={copy} newTab={false}>
                <Tooltip title={t('admin.liveUsers.actions.back')}>
                  <DuncitIconButton aria-label={t('admin.liveUsers.actions.back')} component={RouterLink} to={consolePath(search)} data-testid="live-action-back">
                    <ArrowBackIcon />
                  </DuncitIconButton>
                </Tooltip>
              </ScreenActions>
            }
          />
        </Box>
        {feedback}
      </>
    </PageErrorBoundary>
  );
}
