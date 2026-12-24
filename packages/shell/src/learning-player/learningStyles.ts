import { alpha, type SxProps, type Theme } from '@mui/material/styles';
import { tokens } from '@duncit/theme';

/** The dark wash behind anything drawn on top of the picture: it must read on any frame, in either colour mode. */
export const scrim = (theme: Theme): string => alpha(theme.palette.common.black, tokens.shadow.scrim.dark);

/** A fade from the dark wash to nothing, for the strip the controls sit on. */
export const scrimFade = (theme: Theme, direction: 'to top' | 'to bottom'): string => `linear-gradient(${direction}, ${scrim(theme)}, transparent)`;

/** One style object: what `sx={[...]}` takes as an element (not itself a list or a function). */
export type SxObject = Exclude<SxProps<Theme>, ReadonlyArray<unknown> | ((theme: Theme) => unknown)>;

/** A panel over the picture: the dark wash, white text, the theme's corner. */
export const overPicture: SxObject = {
  bgcolor: (theme) => scrim(theme),
  color: 'common.white',
  borderRadius: 1,
  px: 1.5,
  py: 0.75,
};

/** White icons on the picture, with a ring that shows keyboard focus on any frame. */
export const iconOnPicture: SxObject = {
  color: 'common.white',
  '&.Mui-focusVisible, &:focus-visible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'common.white', outlineOffset: -2 },
  '&.Mui-disabled': { color: (theme: Theme) => alpha(theme.palette.common.white, tokens.state.ring) },
};

/** What sits in a menu over the picture: the paper of the theme, not the picture's wash. */
export const menuPaperSx: SxProps<Theme> = { minWidth: (theme: Theme) => theme.spacing(32), maxWidth: (theme: Theme) => theme.spacing(40), maxHeight: '70vh' };
