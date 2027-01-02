import type { Theme } from '@mui/material/styles';

/** The theme's soft fill (mWeb sets the variable), the hover tint where a surface has none. */
export const softGround = (theme: Theme): string =>
  `var(--duncit-soft, ${theme.palette.action.hover})`;
