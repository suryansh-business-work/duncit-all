import { Chip, Stack } from '@mui/material';

import type { StoreCategoryTile } from '../../graphql/catalog';
import { useStoreT } from '../../i18n';
import { AISLE_ROW_SX, aisleChipSx } from './chipSx';

interface PetCategoryChipsProps {
  petName: string;
  categories: StoreCategoryTile[];
  /** The slug of the aisle in force; '' when every aisle shows. */
  selected: string;
  /** Toggle an aisle. The same slug again clears it. */
  onSelect: (slug: string) => void;
}

/** One pet's aisles as a row of chips: "All" first, the chosen one edged red. */
export function PetCategoryChips({ petName, categories, selected, onSelect }: Readonly<PetCategoryChipsProps>) {
  const { t } = useStoreT();
  const none = selected === '';
  return (
    <Stack
      component="ul"
      direction="row"
      useFlexGap
      aria-label={t('ecommStore.shelf.categoriesFor', { vars: { pet: petName } })}
      sx={AISLE_ROW_SX}
      data-testid="pet-category-chips"
    >
      <li>
        <Chip
          clickable
          label={t('ecommStore.shelf.allCategories')}
          aria-pressed={none}
          onClick={() => onSelect(selected)}
          sx={aisleChipSx(none)}
          data-testid="pet-category-chip-all"
        />
      </li>
      {categories.map((category) => {
        const on = category.slug === selected;
        return (
          <li key={category.id}>
            <Chip
              clickable
              label={category.name}
              aria-pressed={on}
              onClick={() => onSelect(category.slug)}
              sx={aisleChipSx(on)}
              data-testid={`pet-category-chip-${category.id}`}
            />
          </li>
        );
      })}
    </Stack>
  );
}
