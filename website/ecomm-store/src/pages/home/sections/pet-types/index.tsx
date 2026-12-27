import { Box } from '@mui/material';

import { useNavigationData } from '../../../../components/header/navigation';
import { SectionHeading } from '../../../../components/SectionHeading';
import { useStoreT } from '../../../../i18n';
import type { SectionProps } from '../types';
import { PetTile } from './PetTile';
import { petTiles } from './petTiles';

/** PET_TYPES, "Shop by pet": two photo tiles a row, each with that pet's aisles. */
export function PetTypesSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const tiles = petTiles(section, useNavigationData());
  if (tiles.length === 0) return null;
  const title = section.title || t('ecommStore.menu.shopByPet');
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={section.subtitle} />
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: '32px', md: '24px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {tiles.map((tile) => (
          <li key={tile.id}>
            <PetTile tile={tile} />
          </li>
        ))}
      </Box>
    </Box>
  );
}
