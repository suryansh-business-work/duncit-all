import { STORE_TOKENS as T } from '../../../theme/tokens';

/** The filter row's chip: a white pill, or an ink one while its filter is in force. */
export const filterChipSx = (on: boolean) =>
  ({
    height: 44,
    flexShrink: 0,
    gap: '8px',
    px: '18px',
    borderRadius: T.radius.pill,
    border: 1,
    borderColor: on ? T.ink : T.inputBorder,
    bgcolor: on ? T.navBar : T.surface,
    color: on ? T.onBrand : T.ink,
    fontFamily: 'inherit',
    fontWeight: 500,
    fontSize: '1rem',
    whiteSpace: 'nowrap',
  }) as const;
