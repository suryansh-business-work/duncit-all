import type { Theme } from '@mui/material/styles';
import { tokens } from '@duncit/theme';

/**
 * Where a sticky column sits: at the very top of the page's scroller. Sticky
 * offsets are counted inside the scroller's padding, so anything above 0 pushes
 * the column below the video it sits beside.
 */
export const stickyTop = 0;

/** The tallest a sticky column may be: the screen less the header, footer, breadcrumbs and page padding, so it ends above the clock bar. */
export const stickyMaxHeight = (theme: Theme): string => `calc(100dvh - ${tokens.size.headerHeight}px - var(--duncit-footer-height, 0px) - ${theme.spacing(14)})`;

/** A scroll box for a list inside a tab on a phone: its own scroll, a fixed share of the screen. */
export const tabListMaxHeight = (theme: Theme): string => `min(60dvh, ${theme.spacing(60)})`;
