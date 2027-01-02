import { Typography } from '@mui/material';
import { useTranslation } from '../../../i18n/useTranslation';
import { withAll } from '../shopFilterOptions';
import type { ShopFilters } from '../useShopFilters';
import FilterOptionList from './FilterOptionList';

export type FilterDimension = 'category' | 'sub' | 'rating' | 'availability';

/** The choices of the dimension picked on the rail. */
export default function FilterPanel({
  dimension,
  filters,
}: Readonly<{ dimension: FilterDimension; filters: ShopFilters }>) {
  const { t } = useTranslation();
  const all = t('mweb.common.all');
  if (dimension === 'category')
    return (
      <FilterOptionList
        idPrefix="shop-filter-super"
        label={t('mweb.common.category')}
        options={withAll(filters.superOptions, all)}
        value={filters.superId}
        onChange={filters.selectSuper}
      />
    );
  if (dimension === 'rating')
    return (
      <FilterOptionList
        idPrefix="shop-rating"
        label={t('mweb.shop.rating')}
        options={[
          ['0', all],
          ['3', t('mweb.shop.ratingUp', { vars: { stars: 3 } })],
          ['4', t('mweb.shop.ratingUp', { vars: { stars: 4 } })],
        ]}
        value={filters.minRating}
        onChange={filters.setMinRating}
      />
    );
  if (dimension === 'availability')
    return (
      <FilterOptionList
        idPrefix="shop-stock"
        label={t('mweb.shop.availability')}
        options={[
          ['in', t('mweb.shop.inStockOnly')],
          ['all', t('mweb.shop.includeOutOfStock')],
        ]}
        value={filters.includeOutOfStock ? 'all' : 'in'}
        onChange={(value) => filters.setIncludeOutOfStock(value === 'all')}
      />
    );
  if (!filters.superId)
    return (
      <Typography data-testid="shop-filter-pick-category" sx={{ py: 2, fontSize: 14, color: 'text.secondary' }}>
        {t('mweb.shop.pickCategoryFirst')}
      </Typography>
    );
  return (
    <>
      <FilterOptionList
        idPrefix="shop-cat"
        label={t('mweb.common.category')}
        options={withAll(filters.categoryOptions, all)}
        value={filters.categoryId}
        onChange={filters.selectCategory}
      />
      {filters.subOptions.length > 0 && (
        <FilterOptionList
          idPrefix="shop-sub"
          label={t('mweb.shop.subCategory')}
          options={withAll(filters.subOptions, all)}
          value={filters.subId}
          onChange={filters.setSubId}
        />
      )}
    </>
  );
}
