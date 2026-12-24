import type { Theme } from '@mui/material/styles';
import { tokens } from '@duncit/theme';

/**
 * Where a sticky column sits under the console's own sticky header: the header's
 * height plus one step, so the two never overlap and the column never jumps
 * when the page scrolls.
 */
export const stickyTop = (theme: Theme): string => `calc(${tokens.size.headerHeight}px + ${theme.spacing(1)})`;

/** The tallest a sticky column may be: what is left of the screen under the header, so it scrolls on its own. */
export const stickyMaxHeight = (theme: Theme): string => `calc(100dvh - ${tokens.size.headerHeight}px - ${theme.spacing(2)})`;

/** A scroll box for a list inside a tab on a phone: its own scroll, a fixed share of the screen. */
export const tabListMaxHeight = (theme: Theme): string => `min(60dvh, ${theme.spacing(60)})`;
