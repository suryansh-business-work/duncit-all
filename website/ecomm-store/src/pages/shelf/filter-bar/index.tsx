import { Link as RouterLink } from 'react-router';
import { ButtonBase, Link, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton } from '@duncit/buttons';

import type { StoreSearchPage } from '../../../graphql/catalog';
import { useStoreT } from '../../../i18n';
import { paths } from '../../../lib/paths';
import { GUTTER } from '../../../theme/layout';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { ShelfControls, ShelfScope } from '../useShelfFilters';
import { filterChipSx } from './chipSx';
import { FacetGroup } from './FacetGroup';
import { FilterMenu } from './FilterMenu';
import { PriceFilter } from './PriceFilter';
import { SortSelect } from './SortSelect';

interface FilterBarProps {
  page: StoreSearchPage | undefined;
  controls: ShelfControls;
  scope: ShelfScope;
}

/** An on/off filter: pressed it is dark and carries a cross. */
function ToggleChip({ label, on, onToggle }: Readonly<{ label: string; on: boolean; onToggle: () => void }>) {
  return (
    <ButtonBase aria-pressed={on} onClick={onToggle} sx={filterChipSx(on)}>
      {label}
      {on ? <CloseRoundedIcon fontSize="small" aria-hidden /> : null}
    </ButtonBase>
  );
}

/** The filters that open a panel: every one the search answered with something to choose from. */
function FilterMenus({ page, controls, scope }: Readonly<FilterBarProps>) {
  const { t } = useStoreT();
  const { filters } = controls;
  const brands = scope.brand_ids ? [] : (page?.brands ?? []);
  const facets = (page?.facets ?? []).filter((facet) => facet.options.length > 0);
  return (
    <>
      {page && page.price_max > 0 ? (
        <FilterMenu label={t('ecommStore.filters.price')} active={filters.min !== null || filters.max !== null}>
          <PriceFilter floor={page.price_min} ceiling={page.price_max} max={filters.max} onCommit={controls.setPrice} />
        </FilterMenu>
      ) : null}
      {/* The store sells its own brand: only a shelf opened with a brand picked says so. */}
      {filters.brands.length > 0 && brands.length > 0 ? (
        <FilterMenu label={t('ecommStore.filters.brand')} active>
          <FacetGroup title={t('ecommStore.filters.brand')} options={brands.map((b) => ({ value: b.id, label: b.name, count: b.count, selected: b.selected }))} onToggle={controls.toggleBrand} />
        </FilterMenu>
      ) : null}
      {facets.map((facet) => (
        <FilterMenu key={facet.id} label={facet.name} active={facet.options.some((o) => o.selected)}>
          <FacetGroup
            title={facet.name}
            options={facet.options.map((o) => ({ value: o.slug, label: o.label, count: o.count, selected: o.selected }))}
            onToggle={(value) => controls.toggleFacet(facet.slug, value)}
          />
        </FilterMenu>
      ))}
    </>
  );
}

/**
 * Every filter as a row of chips over the shelf, then the count and the order.
 * On a phone the row scrolls sideways off the screen's edge.
 */
export function FilterBar({ page, controls, scope }: Readonly<FilterBarProps>) {
  const { t } = useStoreT();
  const { filters } = controls;
  const counted = page?.pet_types ?? [];
  // One pet alone narrows nothing, unless it is the one in force.
  const pets = scope.pet_type ? [] : counted.filter((pet) => pet.selected || counted.length > 1);
  const narrowed = filters.pet !== '' || filters.category !== '' || filters.brands.length > 0 || Object.keys(filters.facets).length > 0 || filters.min !== null || filters.max !== null || filters.inStock || filters.onSale;
  return (
    <Stack
      direction="row"
      role="group"
      aria-label={t('ecommStore.filters.title')}
      sx={{ alignItems: 'center', gap: { xs: '8px', md: '12px' }, flexWrap: { md: 'wrap' }, mt: { xs: '22px', md: '36px' }, mb: { xs: '22px', md: '32px' }, mx: { xs: `-${GUTTER.xs}`, md: 0 }, px: { xs: GUTTER.xs, md: 0 }, overflowX: { xs: 'auto', md: 'visible' }, scrollbarWidth: 'none' }}
    >
      {pets.map((pet) => (
        <ToggleChip key={pet.id} label={pet.name} on={filters.pet === pet.slug} onToggle={() => controls.setPet(pet.slug ?? pet.id)} />
      ))}
      <FilterMenus page={page} controls={controls} scope={scope} />
      {/* Sold-out products come last on every shelf, so this shows only where a link asked for it. */}
      {filters.inStock ? <ToggleChip label={t('ecommStore.filters.inStock')} on onToggle={() => controls.setInStock(false)} /> : null}
      {/* A filter that would empty the shelf is not offered. */}
      {filters.onSale || (page?.on_sale_count ?? 0) > 0 ? <ToggleChip label={t('ecommStore.filters.onSale')} on={filters.onSale} onToggle={() => controls.setOnSale(!filters.onSale)} /> : null}
      {narrowed ? (
        <DuncitButton color="inherit" onClick={controls.clearAll} sx={{ flexShrink: 0 }}>
          {t('ecommStore.filters.clearAll')}
        </DuncitButton>
      ) : null}
      <Typography aria-live="polite" sx={{ ml: { md: 'auto' }, color: T.subtle, flexShrink: 0, order: { xs: 1, md: 0 } }}>
        {t('ecommStore.shelf.results', { count: page?.total ?? 0 })}
      </Typography>
      <SortSelect value={filters.sort ?? page?.sort ?? 'RELEVANCE'} onChange={controls.setSort} />
      <Link component={RouterLink} to={paths.howWeOrder} sx={{ color: T.subtle, flexShrink: 0, fontSize: '0.9375rem' }}>
        {t('ecommStore.ranking.link')}
      </Link>
    </Stack>
  );
}
