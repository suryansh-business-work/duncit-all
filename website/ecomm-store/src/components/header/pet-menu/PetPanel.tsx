import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack } from '@mui/material';

import type { StoreNavigation, StorePetType } from '../../../graphql/settings';
import { useStoreT } from '../../../i18n';
import { paths } from '../../../lib/paths';
import { CONTENT_SX } from '../../../theme/layout';
import { withMotion } from '../../../theme/motion';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { StoreImage } from '../../StoreImage';
import { categoriesForPet } from '../navigation';
import { AisleTiles, BreedLinks, FilterLinks, MenuHeading, petMenuOf } from './MenuParts';

interface PetPanelProps {
  id: string;
  nav: StoreNavigation;
  pet: StorePetType;
  onNavigate: () => void;
}

const PANEL_SX = {
  position: 'absolute',
  top: '100%',
  left: 0,
  right: 0,
  bgcolor: T.surface,
  color: T.ink,
  borderBottom: 1,
  borderColor: T.border,
  // A short window scrolls the menu, not the page behind it.
  maxHeight: 'calc(100vh - 190px)',
  overflowY: 'auto',
  ...withMotion({ '@keyframes petPanel': { from: { opacity: 0, transform: 'translateY(-8px)' }, to: { opacity: 1, transform: 'none' } }, animation: 'petPanel 180ms ease-out' }),
} as const;

const GRID_SX = {
  ...CONTENT_SX,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 200px) minmax(0, 5fr) minmax(0, 6fr) minmax(0, 6fr)',
  columnGap: '40px',
  py: '32px',
} as const;

/** One pet's whole menu under the header: its picture, its aisles, its filters and its breeds, every entry a link. */
export function PetPanel({ id, nav, pet, onNavigate }: Readonly<PetPanelProps>) {
  const { t } = useStoreT();
  const menu = petMenuOf(nav, pet);
  const everything = t('ecommStore.menu.shopAllPet', { vars: { pet: pet.name } });
  return (
    <Box id={id} role="region" aria-label={pet.name} sx={PANEL_SX} data-testid="pet-menu-panel">
      <Box sx={GRID_SX}>
        <Link component={RouterLink} to={paths.petType(pet.slug)} onClick={onNavigate} underline="hover" sx={{ alignSelf: 'start', display: 'block', color: T.ink, fontWeight: 600, fontSize: '1.125rem' }}>
          {pet.image_url ? (
            <Box sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.panel}px`, overflow: 'hidden', mb: '12px', height: 220 }}>
              <StoreImage src={pet.image_url} alt="" width={200} height={220} sx={{ height: '100%', objectPosition: 'bottom' }} />
            </Box>
          ) : null}
          {everything}
        </Link>
        <Box>
          <AisleTiles aisles={categoriesForPet(nav.categories, pet.id)} onNavigate={onNavigate} />
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '24px', alignContent: 'start' }}>
          <FilterLinks pet={pet} menu={menu} onNavigate={onNavigate} />
          {nav.collections.length > 0 ? (
            <Stack component="section" aria-label={t('ecommStore.menu.collections')}>
              <MenuHeading>{t('ecommStore.menu.collections')}</MenuHeading>
              {nav.collections.map((c) => (
                <Link key={c.id} component={RouterLink} to={paths.collection(c.slug)} onClick={onNavigate} underline="hover" sx={{ color: T.muted, py: '6px' }}>
                  {c.name}
                </Link>
              ))}
            </Stack>
          ) : null}
        </Box>
        <BreedLinks pet={pet} menu={menu} onNavigate={onNavigate} />
      </Box>
    </Box>
  );
}
