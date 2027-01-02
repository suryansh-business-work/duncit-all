import { useCallback, useState } from 'react';
import { Box } from '@mui/material';
import { motion } from '@duncit/auth-tokens';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { useBarOnScroll } from '../../hooks/useBarOnScroll';
import { useTranslation } from '../../i18n/useTranslation';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';
import ErrorBoundary from '../ErrorBoundary';
import { LIVE_DOCK_SHIFT, publishDockHeight } from './dockOffsets';
import LiveCarousel from './LiveCarousel';
import LiveRoleCard from './LiveRoleCard';
import LiveRoleSheets from './LiveRoleSheets';
import { liveRoleGroups, type LiveRole } from './liveRoleGroups';
import { useMyLiveRoles } from './useMyLiveRoles';

function Dock() {
  const { t } = useTranslation();
  const { roles, reload } = useMyLiveRoles();
  const compact = useBarOnScroll(true, '/');
  const [open, setOpen] = useState<LiveRole | null>(null);
  // The tallest the bar has been: the room kept under the page must not shrink
  // mid-scroll, or the scroll position would jump and bring the bar back.
  const [room, setRoom] = useState(0);
  const keepRoom = useCallback((height: number) => setRoom((current) => Math.max(current, height)), []);
  const measured = useCallback((node: HTMLElement | null) => publishDockHeight(keepRoom)(node), [keepRoom]);
  const groups = liveRoleGroups(roles);
  const opened = groups.find((group) => group.role === open);

  if (groups.length === 0) return null;
  return (
    <>
      <Box aria-hidden data-testid="live-dock-room" sx={{ height: `${room}px`, flexShrink: 0 }} />
      <Box
        ref={measured}
        component="section"
        aria-label={t('mweb.liveRoles.barLabel')}
        data-testid="live-dock"
        sx={(theme) => ({
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 'calc(var(--duncit-bottom-nav-overlay-offset, 88px) + var(--duncit-app-banner-offset, 0px))',
          zIndex: theme.zIndex.appBar - 1,
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          display: 'flex',
          flexDirection: 'column',
          // The gaps round the cards belong to the page under them.
          pointerEvents: 'none',
          transform: LIVE_DOCK_SHIFT,
          transition: `transform ${motion.base}ms ${EASE_STANDARD}`,
          [REDUCED_MOTION]: { transition: 'none' },
        })}
      >
        <LiveCarousel>
          {groups.map((group) => (
            <LiveRoleCard key={group.role} group={group} compact={compact} onOpen={() => setOpen(group.role)} />
          ))}
        </LiveCarousel>
      </Box>
      {opened && <LiveRoleSheets key={opened.role} group={opened} onClose={() => setOpen(null)} reload={reload} />}
    </>
  );
}

/**
 * The bar at the foot of Home: one card per part the member plays in something
 * that is on now, and nothing when nothing is. Its own error boundary, so a
 * fault in it leaves the feed standing.
 */
export default function LiveRolesDock() {
  return (
    <ErrorBoundary>
      <Dock />
    </ErrorBoundary>
  );
}
