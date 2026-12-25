import { GlobalStyles } from '@mui/material';
import type { Theme } from '@mui/material/styles';

const MINI = 'body:has([data-mini="true"])';
const TOAST = `${MINI} .MuiSnackbar-anchorOriginBottomCenter`;

/** The mini player's height (16:9 of its width) plus the gap above and below it. */
export const miniPlayerClearanceStyles = (theme: Theme) => ({
  [MINI]: { '--duncit-floating-reserve': `calc(33.75vw + ${theme.spacing(4)})` },
  [theme.breakpoints.up('sm')]: {
    [MINI]: { '--duncit-floating-reserve': `calc(${theme.spacing(44)} * 9 / 16 + ${theme.spacing(4)})` },
  },
  // Toasts sit above the floating video instead of across it.
  [TOAST]: { marginBottom: 'calc(var(--duncit-footer-height, 0px) + var(--duncit-floating-reserve, 0px))' },
});

/**
 * While a video floats in the corner, it declares how much room it takes, so
 * toasts and the Agent's tab keep clear of it.
 */
export default function MiniPlayerClearance() {
  return <GlobalStyles styles={miniPlayerClearanceStyles} />;
}
