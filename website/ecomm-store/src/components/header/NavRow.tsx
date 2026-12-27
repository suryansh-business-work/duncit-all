import { Link as RouterLink, useLocation } from 'react-router';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { isInternalLink, paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { NewTabHint } from '../footer/NewTabHint';
import { useNavigationData } from './navigation';
import { PetMenus } from './pet-menu';

/** How many top aisles the row lists for a store that sells for no pet in particular. */
const MAX_AISLES = 4;

const LINK_SX = {
  flexShrink: 0,
  color: T.ink,
  fontWeight: 500,
  minWidth: 0,
  px: 0,
  borderRadius: 0,
  '&:hover, &[aria-current="page"]': { bgcolor: 'transparent', textDecoration: 'underline', textUnderlineOffset: '8px', textDecorationThickness: '2px' },
} as const;

/** The Deals link stands at the row's end, in the offers' red. */
const DEALS_SX = { ...LINK_SX, color: T.ctaInk } as const;

/** A store path routes in-app and marks the page it is on; anything else opens in a new tab and says so. */
function NavLink({ to, label, active }: Readonly<{ to: string; label: string; active: boolean }>) {
  const isDeals = to === paths.deals;
  const sx = isDeals ? DEALS_SX : LINK_SX;
  return (
    <Box component="li" sx={{ ml: isDeals ? 'auto' : 0 }}>
      {isInternalLink(to) ? (
        <DuncitButton component={RouterLink} to={to} aria-current={active ? 'page' : undefined} sx={sx}>
          {label}
        </DuncitButton>
      ) : (
        <DuncitButton href={to} target="_blank" rel="noopener noreferrer" sx={sx}>
          {label}
          <NewTabHint />
        </DuncitButton>
      )}
    </Box>
  );
}

/**
 * The desktop nav row: a menu per pet, then the operator's links (Sections), or
 * Combos, Breeds, Pet pods, About and Deals when it set none. The aisles are in
 * the pets' menus; without pets the top ones stand in the row.
 */
export function NavRow() {
  const { t } = useStoreT();
  const { pathname } = useLocation();
  const nav = useNavigationData();
  const { nav_links: operatorLinks } = useStoreSettings();
  const hasPets = nav.pet_types.length > 0;
  const aisles = hasPets ? [] : nav.categories.filter((c) => c.show_in_menu).slice(0, MAX_AISLES);
  const links =
    operatorLinks.length > 0
      ? operatorLinks.map((l) => ({ key: `op-${l.label}-${l.link}`, to: l.link, label: l.label }))
      : [
          ...aisles.map((c) => ({ key: c.id, to: paths.category(c.slug), label: c.name })),
          { key: 'combos', to: paths.combos, label: t('ecommStore.menu.combos') },
          { key: 'breeds', to: paths.breeds, label: t('ecommStore.menu.breeds') },
          { key: 'pet-pods', to: paths.petPods, label: t('ecommStore.pods.title') },
          { key: 'about', to: paths.page('about'), label: t('ecommStore.pages.about') },
          { key: 'deals', to: paths.deals, label: t('ecommStore.menu.deals') },
        ];
  return (
    <Stack component="nav" direction="row" aria-label={t('ecommStore.menu.main')} sx={{ alignItems: 'center', gap: '36px', height: 52, minWidth: 0 }}>
      {hasPets ? <PetMenus nav={nav} /> : null}
      <Stack component="ul" direction="row" sx={{ listStyle: 'none', m: 0, p: 0, gap: '36px', flexGrow: 1, minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
        {links.map((link) => (
          <NavLink key={link.key} to={link.to} label={link.label} active={pathname === link.to} />
        ))}
      </Stack>
    </Stack>
  );
}
