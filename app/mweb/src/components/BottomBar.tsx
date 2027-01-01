import { useEffect, type ReactNode } from 'react';
import { BottomNavigation, Paper } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { APP_SHELL_MAX_WIDTH } from '../app/appLayout';

const NAV_BOTTOM_GAP = 0;
const NAV_CONTENT_GAP = 56;
const NAV_OVERLAY_GAP = 10;

interface Props {
  /** The bar's accessible name. */
  label: string;
  testId: string;
  /** The open tab's value; false marks none. */
  value: string | false;
  onChange: (value: string) => void;
  /** Out of the way while the reader moves down the page. */
  hidden?: boolean;
  /** The tabs, as MUI BottomNavigationActions. */
  children: ReactNode;
}

/** Publishes the bar's height for the pages and bars above it, for as long as the bar is on screen. */
const publishHeight = (node: HTMLElement) => {
  const root = document.documentElement;
  const updateOffset = () => {
    const height = Math.ceil(node.getBoundingClientRect().height);
    const overlayOffset = height + NAV_BOTTOM_GAP + NAV_OVERLAY_GAP;
    const contentOffset = height + NAV_BOTTOM_GAP + NAV_CONTENT_GAP;
    root.style.setProperty('--duncit-bottom-nav-height', `${height}px`);
    root.style.setProperty('--duncit-bottom-nav-offset', `${overlayOffset}px`);
    root.style.setProperty('--duncit-bottom-nav-overlay-offset', `${overlayOffset}px`);
    root.style.setProperty('--duncit-bottom-nav-content-offset', `${contentOffset}px`);
  };
  updateOffset();
  const observer = new ResizeObserver(updateOffset);
  observer.observe(node);
  window.addEventListener('resize', updateOffset);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', updateOffset);
    root.style.removeProperty('--duncit-bottom-nav-height');
    root.style.removeProperty('--duncit-bottom-nav-offset');
    root.style.removeProperty('--duncit-bottom-nav-overlay-offset');
    root.style.removeProperty('--duncit-bottom-nav-content-offset');
  };
};

/** How far what floats above the bar moves down with it: its height while it is away. */
const SHIFT_VAR = '--duncit-bottom-nav-shift';

/**
 * The bar at the foot of the app: the member's five places, or a studio's own
 * tabs. It publishes its height, which every page and bar above it reads.
 */
export default function BottomBar({ label, testId, value, onChange, hidden = false, children }: Readonly<Props>) {
  useEffect(() => {
    if (!hidden) return undefined;
    const root = document.documentElement;
    root.style.setProperty(SHIFT_VAR, 'var(--duncit-bottom-nav-height, 0px)');
    return () => {
      root.style.removeProperty(SHIFT_VAR);
    };
  }, [hidden]);

  // Edge-to-edge flat surface bar — full width, no radius, active tab in the
  // coral accent. Light: no top line, a faint lift; dark: the card hairline
  // (`--duncit-card-border` is transparent in light), the shadow sinks into
  // the ground. Native's BottomNav draws the same bar.
  return (
    <Paper
      ref={publishHeight}
      component="nav"
      aria-label={label}
      data-testid={testId}
      data-hidden={hidden || undefined}
      elevation={0}
      square
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        width: '100%',
        bottom: 0,
        zIndex: (t) => t.zIndex.appBar,
        border: 0,
        borderTop: '1px solid var(--duncit-card-border)',
        borderRadius: 0,
        overflow: 'hidden',
        p: 0,
        pb: 'env(safe-area-inset-bottom)',
        bgcolor: 'background.paper',
        boxShadow: (theme) => `0 -2px 12px ${alpha(theme.palette.common.black, 0.06)}`,
        transform: hidden ? 'translateY(100%)' : 'none',
        transition: (theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
        // A keyboard reaching a tab brings the bar back.
        '&:focus-within': { transform: 'none' },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <BottomNavigation
        showLabels
        value={value}
        onChange={(_e, next) => onChange(next)}
        sx={{
          height: 64,
          border: 0,
          width: '100%',
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          bgcolor: 'transparent',
          '& .MuiBottomNavigationAction-root': {
            minWidth: 0,
            mx: 0,
            px: 0.25,
            py: 0.5,
            borderRadius: 0,
            color: 'text.secondary',
            transition: 'color 180ms ease',
          },
          '& .MuiBottomNavigationAction-root.Mui-selected': {
            color: 'secondary.main',
          },
          '& .nav-icon-wrap': {
            width: 44,
            height: 28,
            display: 'grid',
            placeItems: 'center',
            mb: 0.25,
          },
          '& .nav-icon-wrap .MuiSvgIcon-root': {
            fontSize: 24,
          },
          '& .MuiBottomNavigationAction-label': {
            fontSize: 11,
            fontWeight: 600,
            mt: 0,
          },
          '& .MuiBottomNavigationAction-label.Mui-selected': {
            fontSize: 11,
            color: 'secondary.main',
          },
        }}
      >
        {children}
      </BottomNavigation>
    </Paper>
  );
}
