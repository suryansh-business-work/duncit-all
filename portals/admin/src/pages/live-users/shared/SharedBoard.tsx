import { useEffect, useMemo } from 'react';
import { Box, Chip, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation, useWakeLock } from '@duncit/shell';
import type { LiveDashboardLinkInfo } from '../documents';
import LiveBoard from '../LiveBoard';
import ScreenActions from '../ScreenActions';
import { useLiveFilter, type LiveFilterState } from '../liveFilter';
import { useCopyLink } from '../useCopyLink';
import { useSharedDashboard } from '../useLiveDashboard';
import { refusalOf } from './linkPass';

interface Props {
  token: string;
  pass: string | null;
  link: LiveDashboardLinkInfo;
  /** The server refused the reading: the page shows why (expired, revoked, a new password, sign in). */
  onRefused: (code: string) => void;
}

/** Codes that end the board; anything else (a network blip) keeps the figures on screen with the Offline status. */
const ENDING = new Set(['LINK_EXPIRED', 'LINK_REVOKED', 'NOT_FOUND', 'PASSWORD_REQUIRED', 'UNAUTHENTICATED', 'FORBIDDEN']);

/** The board through a share link: the link's filters to start with, a re-read every 30 seconds, the TV layout on a large screen. */
export default function SharedBoard({ token, pass, link, onRefused }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const tv = useMediaQuery(theme.breakpoints.up('md'));
  const start = useMemo<Partial<LiveFilterState>>(() => ({ ...link.filter }), [link.filter]);
  const { filter, setFilter } = useLiveFilter(start);
  const reading = useSharedDashboard(token, pass, filter, false);
  const { copy, feedback } = useCopyLink();
  useWakeLock();

  const code = refusalOf(reading.error);
  useEffect(() => {
    if (code && ENDING.has(code)) onRefused(code);
  }, [code, onRefused]);

  return (
    <Box
      component="main"
      sx={{ height: tv ? '100dvh' : 'auto', overflow: tv ? 'hidden' : 'visible', bgcolor: 'background.default', p: { xs: 1.5, md: 2, xl: 3 } }}
      data-testid="live-shared-board"
    >
      <LiveBoard
        tv={tv}
        reading={reading}
        filter={filter}
        onFilterChange={setFilter}
        actions={
          <ScreenActions url={globalThis.location.href} onCopy={copy} newTab={false}>
            <Chip size="small" variant="outlined" label={`${t('admin.liveUsers.shared.badge')} · ${link.label}`} sx={{ mr: 1, maxWidth: (th) => th.spacing(40) }} />
          </ScreenActions>
        }
      />
      {feedback}
    </Box>
  );
}
