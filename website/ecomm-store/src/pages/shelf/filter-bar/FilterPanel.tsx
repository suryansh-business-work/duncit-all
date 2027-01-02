import { ButtonBase, Stack } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton } from '@duncit/buttons';

import type { StoreSearchPage } from '../../../graphql/catalog';
import { useStoreT } from '../../../i18n';
import type { ShelfControls, ShelfScope } from '../useShelfFilters';
import { filterChipSx } from './chipSx';
import { FacetGroup } from './FacetGroup';
import { PriceFilter } from './PriceFilter';

export interface FilterProps {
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

/** Every filter the search answered with something to choose from, one under the other. */
export function FilterPanel({ page, controls, scope }: Readonly<FilterProps>) {
  const { t } = useStoreT();
  const { filters } = controls;
  const counted = page?.pet_types ?? [];
  // One pet alone narrows nothing, unless it is the one in force.
  const pets = scope.pet_type ? [] : counted.filter((pet) => pet.selected || counted.length > 1);
  const brands = scope.brand_ids ? [] : (page?.brands ?? []);
  const facets = (page?.facets ?? []).filter((facet) => facet.options.length > 0);
  const narrowed = filters.pet !== '' || filters.category !== '' || filters.brands.length > 0 || Object.keys(filters.facets).length > 0 || filters.min !== null || filters.max !== null || filters.inStock || filters.onSale;
  // A filter that would empty the shelf is not offered.
  const saleOffered = filters.onSale || (page?.on_sale_count ?? 0) > 0;
  return (
    <Stack sx={{ gap: '20px' }}>
      {pets.length > 0 || filters.inStock || saleOffered ? (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: '8px' }}>
          {pets.map((pet) => (
            <ToggleChip key={pet.id} label={pet.name} on={filters.pet === pet.slug} onToggle={() => controls.setPet(pet.slug ?? pet.id)} />
          ))}
          {/* Sold-out products come last on every shelf, so this shows only where a link asked for it. */}
          {filters.inStock ? <ToggleChip label={t('ecommStore.filters.inStock')} on onToggle={() => controls.setInStock(false)} /> : null}
          {saleOffered ? <ToggleChip label={t('ecommStore.filters.onSale')} on={filters.onSale} onToggle={() => controls.setOnSale(!filters.onSale)} /> : null}
        </Stack>
      ) : null}
      {page && page.price_max > 0 ? <PriceFilter floor={page.price_min} ceiling={page.price_max} max={filters.max} onCommit={controls.setPrice} /> : null}
      {/* The store sells its own brand: only a shelf opened with a brand picked says so. */}
      {filters.brands.length > 0 && brands.length > 0 ? (
        <FacetGroup title={t('ecommStore.filters.brand')} options={brands.map((b) => ({ value: b.id, label: b.name, count: b.count, selected: b.selected }))} onToggle={controls.toggleBrand} />
      ) : null}
      {facets.map((facet) => (
        <FacetGroup
          key={facet.id}
          title={facet.name}
          options={facet.options.map((o) => ({ value: o.slug, label: o.label, count: o.count, selected: o.selected }))}
          onToggle={(value) => controls.toggleFacet(facet.slug, value)}
        />
      ))}
      {narrowed ? (
        <DuncitButton variant="outlined" color="inherit" onClick={controls.clearAll} fullWidth>
          {t('ecommStore.filters.clearAll')}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
