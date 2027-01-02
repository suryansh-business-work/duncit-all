import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';

import type { StoreCategoryNode, StoreNavigation, StorePetMenu, StorePetType } from '../../../graphql/settings';
import { useStoreT } from '../../../i18n';
import { paths } from '../../../lib/paths';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { StoreImage } from '../../StoreImage';
import { menuChildren } from '../navigation';

const EMPTY_MENU: Omit<StorePetMenu, 'pet_type_id'> = { groups: [], breed_facet: '', breeds: [] };

/** What a pet's menu offers beside its aisles; nothing until the server says. */
export const petMenuOf = (nav: StoreNavigation, pet: StorePetType) => nav.pet_menus.find((menu) => menu.pet_type_id === pet.id) ?? EMPTY_MENU;

const HEADING_SX = { fontWeight: 600, fontSize: '1.0625rem', mb: '10px' } as const;
const LINK_SX = { color: T.muted, py: '6px', width: 'fit-content', '&:hover': { color: T.ink } } as const;

export function MenuHeading({ children }: Readonly<{ children: string }>) {
  return (
    <Typography component="h3" sx={HEADING_SX}>
      {children}
    </Typography>
  );
}

interface PartProps {
  pet: StorePetType;
  onNavigate: () => void;
}

/** A pet's aisles, each with its picture, its sub-aisles under it. */
export function AisleTiles({ aisles, onNavigate }: Readonly<{ aisles: StoreCategoryNode[]; onNavigate: () => void }>) {
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px' }}>
      {aisles.map((aisle) => (
        <li key={aisle.id}>
          <Link component={RouterLink} to={paths.category(aisle.slug)} onClick={onNavigate} underline="hover" sx={{ display: 'block', color: T.ink, fontWeight: 600 }}>
            {aisle.image_url ? (
              <Box sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.panel}px`, p: '12px', mb: '8px' }}>
                <StoreImage src={aisle.image_url} alt="" width={160} height={104} />
              </Box>
            ) : null}
            {aisle.name}
          </Link>
          {menuChildren(aisle).map((child) => (
            <Link key={child.id} component={RouterLink} to={paths.category(child.slug)} onClick={onNavigate} underline="hover" sx={{ ...LINK_SX, display: 'block' }}>
              {child.name}
            </Link>
          ))}
        </li>
      ))}
    </Box>
  );
}

/** One list per filter ("Age", "Breed size"), each entry opening the pet's shelf already narrowed. */
export function FilterLinks({ pet, menu, onNavigate }: Readonly<PartProps & { menu: Omit<StorePetMenu, 'pet_type_id'> }>) {
  return menu.groups.map((group) => (
    <Stack key={group.facet} component="section" aria-label={group.name}>
      <MenuHeading>{group.name}</MenuHeading>
      {group.options.map((option) => (
        <Link key={option.slug} component={RouterLink} to={paths.petShelf(pet.slug, group.facet, option.slug)} onClick={onNavigate} underline="hover" sx={LINK_SX}>
          {option.label}
        </Link>
      ))}
    </Stack>
  ));
}

/** The pet's breeds by their photo: each opens what suits that breed. */
export function BreedLinks({ pet, menu, onNavigate }: Readonly<PartProps & { menu: Omit<StorePetMenu, 'pet_type_id'> }>) {
  const { t } = useStoreT();
  if (menu.breeds.length === 0) return null;
  return (
    <Stack component="section" aria-label={t('ecommStore.menu.byBreed')}>
      <MenuHeading>{t('ecommStore.menu.byBreed')}</MenuHeading>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', columnGap: '12px', rowGap: '16px' }}>
        {menu.breeds.map((breed) => (
          <li key={breed.id}>
            <Link component={RouterLink} to={paths.petShelf(pet.slug, menu.breed_facet, breed.slug)} onClick={onNavigate} underline="hover" sx={{ display: 'block', color: T.ink, textAlign: 'center', fontSize: '0.875rem', lineHeight: 1.25 }}>
              <Box sx={{ aspectRatio: '1', borderRadius: '50%', overflow: 'hidden', bgcolor: T.brandTint, mb: '6px' }}>
                <StoreImage src={breed.image_url} alt="" width={96} height={96} sx={{ objectFit: 'cover', objectPosition: '50% 20%' }} />
              </Box>
              {breed.name}
            </Link>
          </li>
        ))}
      </Box>
      <Link component={RouterLink} to={paths.breeds} onClick={onNavigate} sx={{ mt: '14px', color: T.ink, fontWeight: 600, width: 'fit-content' }}>
        {t('ecommStore.menu.allBreeds')}
      </Link>
    </Stack>
  );
}
