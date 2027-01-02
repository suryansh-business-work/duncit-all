import { useState } from 'react';
import { Box, ButtonBase, Dialog, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RADIUS } from '../../../theme';
import { useTranslation } from '../../../i18n/useTranslation';
import type { ShopFilters } from '../useShopFilters';
import FilterPanel, { type FilterDimension } from './FilterPanel';

const DIMENSIONS: ReadonlyArray<readonly [FilterDimension, string]> = [
  ['category', 'mweb.common.category'],
  ['sub', 'mweb.shop.subCategory'],
  ['rating', 'mweb.shop.rating'],
  ['availability', 'mweb.shop.availability'],
];

/** Which rail entries carry a value, for the dot beside their name. */
function hasValue(filters: ShopFilters): Record<FilterDimension, boolean> {
  return {
    category: filters.superId !== '',
    sub: filters.categoryId !== '',
    rating: filters.minRating !== '0',
    availability: filters.includeOutOfStock,
  };
}

interface Props {
  open: boolean;
  filters: ShopFilters;
  onClose: () => void;
}

/** The full-screen filters: dimensions on a rail, their choices beside it. A
 * choice applies at once, and the button says how many products that leaves. */
export default function ShopFilterScreen({ open, filters, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [dimension, setDimension] = useState<FilterDimension>('category');
  const marked = hasValue(filters);
  const count = filters.visible.length;
  return (
    <Dialog fullScreen open={open} onClose={onClose} aria-labelledby="shop-filters-title">
      <Box
        data-testid="shop-filters"
        sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: 'background.paper' }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            pt: 2.75,
            pr: 1.25,
            pb: 1.25,
            pl: `${spacing.screen}px`,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Typography id="shop-filters-title" component="h2" sx={{ flex: 1, fontSize: 20, fontWeight: 700 }}>
            {t('mweb.shop.filtersTitle')}
          </Typography>
          <DuncitIconButton
            data-testid="shop-filter-close"
            aria-label={t('mweb.shop.closeFilters')}
            onClick={onClose}
            sx={{ width: 44, height: 44 }}
          >
            <CloseRoundedIcon />
          </DuncitIconButton>
        </Box>
        <Box sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <Box sx={{ width: 140, flexShrink: 0, bgcolor: 'action.hover', overflowY: 'auto' }}>
            {DIMENSIONS.map(([key, labelKey]) => {
              const active = key === dimension;
              return (
                <ButtonBase
                  key={key}
                  data-testid={`shop-filter-rail-${key}`}
                  aria-pressed={active}
                  onClick={() => setDimension(key)}
                  sx={{
                    width: '100%',
                    height: 56,
                    px: 1.5,
                    justifyContent: 'space-between',
                    fontFamily: 'inherit',
                    fontSize: 14,
                    fontWeight: 700,
                    color: active ? 'text.primary' : 'text.secondary',
                    bgcolor: active ? 'background.paper' : 'transparent',
                    boxShadow: (theme) => (active ? `inset 3px 0 0 ${theme.palette.primary.main}` : 'none'),
                  }}
                >
                  {t(labelKey)}
                  {marked[key] && (
                    <Box
                      component="span"
                      data-testid={`shop-filter-dot-${key}`}
                      sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: 'primary.main' }}
                    />
                  )}
                </ButtonBase>
              );
            })}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, overflowY: 'auto', px: `${spacing.screen}px` }}>
            <FilterPanel dimension={dimension} filters={filters} />
          </Box>
        </Box>
        <Box
          sx={{
            display: 'flex',
            gap: 1.5,
            px: `${spacing.screen}px`,
            pt: 1.5,
            pb: 'calc(24px + env(safe-area-inset-bottom, 0px))',
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <DuncitButton
            data-testid="shop-filter-clear"
            color="inherit"
            onClick={filters.clearFilters}
            sx={{ width: 110, fontWeight: 700 }}
          >
            {t('mweb.shop.clearAll')}
          </DuncitButton>
          <DuncitButton
            data-testid="shop-filter-apply"
            variant="contained"
            onClick={onClose}
            sx={{ flex: 1, height: 52, borderRadius: `${RADIUS.input}px` }}
          >
            {t(count === 1 ? 'mweb.shop.showProductsOne' : 'mweb.shop.showProducts', { vars: { count } })}
          </DuncitButton>
        </Box>
      </Box>
    </Dialog>
  );
}
