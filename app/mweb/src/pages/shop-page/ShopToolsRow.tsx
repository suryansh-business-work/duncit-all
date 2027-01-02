import { Box, ButtonBase, Typography } from '@mui/material';
import SortRoundedIcon from '@mui/icons-material/SortRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import { spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { ShopSort } from './queries';

const TOOL_SX = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.75,
  height: 44,
  fontSize: 14,
  fontWeight: 700,
  fontFamily: 'inherit',
} as const;

const SORT_LABEL_KEYS: Record<ShopSort, string> = {
  NAME: 'mweb.shop.sortButton',
  PRICE_ASC: 'mweb.shop.sortShortLow',
  PRICE_DESC: 'mweb.shop.sortShortHigh',
};

interface Props {
  count: number;
  /** While searching the count names results, not products. */
  searching: boolean;
  sort: ShopSort;
  filterCount: number;
  onSort: () => void;
  onFilter: () => void;
}

/** "6 products | Sort | Filter": always in reach above the grid. */
export default function ShopToolsRow({ count, searching, sort, filterCount, onSort, onFilter }: Readonly<Props>) {
  const { t } = useTranslation();
  const noun = searching ? 'result' : 'product';
  const countKey = count === 1 ? `mweb.shop.${noun}CountOne` : `mweb.shop.${noun}Count`;
  return (
    <Box
      data-testid="shop-tools"
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 52, px: `${spacing.screen}px`, py: 0.75 }}
    >
      <Typography data-testid="shop-count" role="status" sx={{ flex: 1, fontSize: 13, color: 'text.secondary' }}>
        {t(countKey, { vars: { count } })}
      </Typography>
      <ButtonBase data-testid="shop-sort-open" aria-haspopup="dialog" onClick={onSort} sx={TOOL_SX}>
        <SortRoundedIcon sx={{ fontSize: 18 }} />
        {t(SORT_LABEL_KEYS[sort])}
      </ButtonBase>
      <Box aria-hidden sx={{ width: '1px', height: 16, bgcolor: 'divider' }} />
      <ButtonBase data-testid="shop-filter-toggle" aria-haspopup="dialog" onClick={onFilter} sx={TOOL_SX}>
        <TuneRoundedIcon sx={{ fontSize: 18 }} />
        {t('mweb.shop.filterButton')}
        {filterCount > 0 && (
          <Box
            component="span"
            data-testid="shop-filter-count"
            sx={{
              minWidth: 18,
              height: 18,
              px: 0.5,
              borderRadius: 999,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: 11,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {filterCount}
          </Box>
        )}
      </ButtonBase>
    </Box>
  );
}
