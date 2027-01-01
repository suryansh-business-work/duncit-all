import { Children, isValidElement, useEffect, type ReactNode } from 'react';
import { Box, BottomNavigation, Paper } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { dock, motion } from '@duncit/auth-tokens';
import { APP_SHELL_MAX_WIDTH } from '../app/appLayout';
import { EASE_STANDARD, REDUCED_MOTION } from '../theme/motion';
import BottomBarHighlight from './BottomBarHighlight';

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

  // A floating, rounded bar with a tint that slides behind the open tab. The
  // outer box holds the gap round it, so the published height already counts it.
  // Native's FloatingDock draws the same bar.
  const tabs = Children.toArray(children).filter(isValidElement<{ value?: string }>);
  const open = tabs.findIndex((tab) => tab.props.value === value);
  return (
    <Box
      ref={publishHeight}
      sx={(theme) => ({
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: theme.zIndex.appBar,
        px: `${dock.inset}px`,
        pb: `calc(${dock.gap}px + env(safe-area-inset-bottom))`,
        display: 'flex',
        justifyContent: 'center',
        // The gap round the bar belongs to the page under it.
        pointerEvents: 'none',
        // Past its own height, so the shadow leaves the screen with it.
        transform: hidden ? 'translateY(calc(100% + 24px))' : 'none',
        transition: theme.transitions.create('transform', { duration: motion.base, easing: EASE_STANDARD }),
        // A keyboard reaching a tab brings the bar back.
        '&:focus-within': { transform: 'none' },
        [REDUCED_MOTION]: { transition: 'none' },
      })}
    >
      <Paper
        component="nav"
        aria-label={label}
        data-testid={testId}
        data-hidden={hidden || undefined}
        elevation={0}
        square
        sx={(theme) => ({
          position: 'relative',
          pointerEvents: 'auto',
          width: '100%',
          maxWidth: APP_SHELL_MAX_WIDTH,
          borderRadius: `${dock.radius}px`,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.background.paper, dock.surfaceAlpha),
          backdropFilter: `blur(${dock.blur}px)`,
          boxShadow: `0 12px 32px ${alpha(theme.palette.common.black, theme.palette.mode === 'dark' ? 0.45 : 0.12)}`,
        })}
      >
        <BottomBarHighlight testId={`${testId}-highlight`} index={open} count={tabs.length} />
        <BottomNavigation
          showLabels
          value={value}
          onChange={(_e, next) => onChange(next)}
          sx={(theme) => ({
            position: 'relative',
            height: dock.height - 2,
            px: `${dock.padding}px`,
            bgcolor: 'transparent',
            '& .MuiBottomNavigationAction-root': {
              minWidth: 0,
              maxWidth: 'none',
              mx: 0,
              px: 0.25,
              py: 0.5,
              borderRadius: `${dock.pillRadius}px`,
              color: 'text.secondary',
              transition: theme.transitions.create('color', { duration: motion.fast, easing: EASE_STANDARD }),
            },
            '& .MuiBottomNavigationAction-root.Mui-selected': {
              color: 'text.primary',
            },
            '& .nav-icon-wrap': {
              width: 44,
              height: dock.iconBox,
              display: 'grid',
              placeItems: 'center',
            },
            '& .nav-icon-wrap .MuiSvgIcon-root': {
              fontSize: dock.icon,
            },
            '& .MuiBottomNavigationAction-label': {
              fontSize: dock.labelSize,
              lineHeight: `${dock.labelLine}px`,
              fontWeight: 600,
              mt: 0,
            },
            '& .MuiBottomNavigationAction-label.Mui-selected': {
              fontSize: dock.labelSize,
              color: 'text.primary',
            },
          })}
        >
          {children}
        </BottomNavigation>
      </Paper>
    </Box>
  );
}
