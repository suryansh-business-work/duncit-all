import { STORE_TOKENS as T } from '../../theme/tokens';

/** A shelf's aisle chip: a cream pill, red-edged on sand while it is the one in force. */
export const aisleChipSx = (selected: boolean) =>
  ({
    height: 44,
    borderRadius: T.radius.pill,
    fontWeight: 700,
    fontSize: '0.875rem',
    bgcolor: selected ? T.brandTint : T.surface,
    color: selected ? T.ctaInk : T.ink,
    border: 1.5,
    borderColor: selected ? T.brand : T.border,
    '&:hover': { bgcolor: selected ? T.brandTint : T.surface },
    '& .MuiChip-label': { px: '15px' },
  }) as const;

/** A row of aisle chips, wrapping onto a second line. */
export const AISLE_ROW_SX = { listStyle: 'none', p: 0, m: 0, flexWrap: 'wrap', gap: '8px' } as const;
