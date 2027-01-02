/**
 * The phone look (mWeb, and a portal opened at phone width): the Venue Studio
 * app's flat cards, dot statuses and grouped rows. Every style here is behind
 * the `sm` breakpoint, so a desktop screen is drawn as before (but for
 * `rowHairlinesSx`, which a list takes at any width).
 */
import { useTheme, type SxProps, type Theme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { layout, radii, spacing } from '@duncit/auth-tokens';

type SystemStyles = Exclude<SxProps<Theme>, ((theme: Theme) => unknown) | ReadonlyArray<unknown>>;

const phoneQuery = (theme: Theme) => theme.breakpoints.down('sm');

/** Whether this is a phone-width screen, for the parts whose markup differs there. With no theme provided, MUI's default one answers. */
export const useIsPhone = (): boolean => useMediaQuery(phoneQuery(useTheme()), { noSsr: true });

/** Styles that apply at phone width only. */
export const onPhone =
  (styles: SystemStyles) =>
  (theme: Theme): SystemStyles => ({ [phoneQuery(theme)]: styles });

/** The app's soft ground under chips, discs and tracks (mWeb sets the variable; a portal falls back). */
export const softGround = (theme: Theme): string => `var(--duncit-soft, ${theme.palette.action.hover})`;

/** A status chip as the app draws it: a dot in the tone, then the word. */
export const dotStatusSx = (tone: string) =>
  onPhone({
    height: 'auto',
    gap: `${spacing.sm}px`,
    border: 0,
    bgcolor: 'transparent',
    color: 'text.primary',
    '& .MuiChip-label': { px: 0 },
    '&::before': { content: '""', width: spacing.sm, height: spacing.sm, flexShrink: 0, borderRadius: '50%', bgcolor: `${tone}.main` },
  });

/**
 * A report card's row of figures as the app draws it: no tiles, each figure
 * centred with its number over its name. Spread on the row that holds them.
 */
export const reportFiguresSx = onPhone({
  flexWrap: 'nowrap',
  // Doubled so it beats a tile's own padding and ground, which come later in the sheet.
  '&& > *': { flex: 1, minWidth: 0, p: 0, bgcolor: 'transparent', display: 'flex', flexDirection: 'column-reverse', textAlign: 'center' },
});

/** The app's soft neutral button: dark words on the soft ground, its icon in the accent. */
export const softButtonSx = onPhone({
  border: 0,
  color: 'text.primary',
  bgcolor: softGround,
  '&:hover': { bgcolor: softGround },
  '& .MuiButton-startIcon': { color: 'primary.main' },
});

/** The app's neutral outline button: dark words in a hairline, its icon in the accent. */
export const neutralButtonSx = onPhone({
  color: 'text.primary',
  borderColor: 'divider',
  '& .MuiButton-startIcon': { color: 'primary.main' },
});

/**
 * A hairline between a list's rows, none above the first. The doubled `&` beats
 * a pressable row's own `border: 0`, which comes later in the sheet.
 */
export const rowHairlinesSx = { '&& > * + *': { borderTop: 1, borderColor: 'divider' } } as const;

/** A list as one white rounded card with a hairline between its rows. */
export const groupedListSx = onPhone({
  py: 0,
  overflow: 'hidden',
  bgcolor: 'background.paper',
  borderRadius: `${radii.xl}px`,
  ...rowHairlinesSx,
});

/** An icon on its soft round disc: the app's IconDisc. Spread on the icon itself. */
export const iconDiscSx = (theme: Theme): SystemStyles => ({
  [phoneQuery(theme)]: {
    width: layout.touchTargetIos,
    height: layout.touchTargetIos,
    p: 1,
    borderRadius: '50%',
    bgcolor: softGround(theme),
  },
});
