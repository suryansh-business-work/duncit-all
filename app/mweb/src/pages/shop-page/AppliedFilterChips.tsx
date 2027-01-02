import { Box, ButtonBase, Chip } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { alpha } from '@mui/material/styles';
import { spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { ShopFilters } from './useShopFilters';

interface Applied {
  key: string;
  label: string;
  clear: () => void;
}

const nameOf = (options: ShopFilters['superOptions'], id: string): string | undefined =>
  options.find(([value]) => value === id)?.[1];

/** What is narrowing the list right now, each with its own way out. */
export default function AppliedFilterChips({ filters }: Readonly<{ filters: ShopFilters }>) {
  const { t } = useTranslation();
  const category = nameOf(filters.superOptions, filters.superId);
  const sub = nameOf(filters.subOptions, filters.subId) ?? nameOf(filters.categoryOptions, filters.categoryId);
  const applied: Applied[] = [];
  if (category) applied.push({ key: 'category', label: category, clear: () => filters.selectSuper('') });
  if (sub) applied.push({ key: 'sub', label: sub, clear: () => filters.selectCategory('') });
  if (filters.minRating !== '0')
    applied.push({
      key: 'rating',
      label: t('mweb.shop.ratingUp', { vars: { stars: filters.minRating } }),
      clear: () => filters.setMinRating('0'),
    });
  if (filters.includeOutOfStock)
    applied.push({
      key: 'stock',
      label: t('mweb.shop.includeOutOfStock'),
      clear: () => filters.setIncludeOutOfStock(false),
    });
  if (applied.length === 0) return null;
  return (
    <Box
      data-testid="shop-applied"
      sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: `${spacing.screen}px`, pb: 1.75 }}
    >
      {applied.map((item) => (
        <Chip
          key={item.key}
          data-testid={`shop-applied-${item.key}`}
          label={item.label}
          aria-label={t('mweb.shop.removeFilter', { vars: { name: item.label } })}
          onClick={item.clear}
          onDelete={item.clear}
          deleteIcon={<CloseRoundedIcon />}
          sx={{
            height: 32,
            fontWeight: 700,
            fontSize: 13,
            color: 'primary.dark',
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
            '& .MuiChip-deleteIcon': { fontSize: 14, color: 'inherit' },
          }}
        />
      ))}
      <ButtonBase
        data-testid="shop-applied-clear"
        onClick={filters.clearFilters}
        sx={{ ml: 'auto', minHeight: 32, fontFamily: 'inherit', fontSize: 13, fontWeight: 700, color: 'primary.main' }}
      >
        {t('mweb.shop.clearAll')}
      </ButtonBase>
    </Box>
  );
}
