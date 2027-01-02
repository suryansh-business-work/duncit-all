import { Link as RouterLink, useLocation } from 'react-router';
import { Box, Stack, useScrollTrigger } from '@mui/material';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import type { ReactNode } from 'react';
import { DuncitIconButton } from '@duncit/buttons';

import { useStoreSettings } from '../providers/StoreSettingsProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

interface NavItem {
  to: string;
  labelKey: string;
  icon: ReactNode;
  /** Other paths that light this tab up. */
  match: (pathname: string) => boolean;
}

const HOME: NavItem = { to: paths.home, labelKey: 'ecommStore.nav.home', icon: <HomeRoundedIcon />, match: (p) => p === '/' };
const SHOP_PREFIXES = ['/shop', '/c/', '/pet/', '/collections/', '/brand', '/search', '/p/'] as const;
const SHOP: NavItem = {
  to: paths.shop,
  labelKey: 'ecommStore.nav.shop',
  icon: <GridViewRoundedIcon />,
  match: (p) => SHOP_PREFIXES.some((prefix) => p.startsWith(prefix)),
};
const AUTOSHIP: NavItem = {
  to: paths.autoship,
  labelKey: 'ecommStore.nav.autoship',
  icon: <SyncRoundedIcon />,
  match: (p) => p.startsWith('/autoship'),
};
const PROFILE: NavItem = {
  to: paths.account,
  labelKey: 'ecommStore.nav.profile',
  icon: <PersonOutlineRoundedIcon />,
  match: (p) => p.startsWith('/account') || p === '/wishlist',
};

/** The phone's floating light pill: Home, Shop, Autoship (when on), Profile. It steps aside while the page scrolls down, so it covers nothing being read. */
export function BottomNav() {
  const { t } = useStoreT();
  const { pathname } = useLocation();
  const { autoship_enabled: autoship } = useStoreSettings();
  const goingDown = useScrollTrigger();
  if (pathname.startsWith(paths.checkout)) return null;
  const items = autoship ? [HOME, SHOP, AUTOSHIP, PROFILE] : [HOME, SHOP, PROFILE];
  return (
    <Box
      component="nav"
      aria-label={t('ecommStore.nav.label')}
      sx={{
        display: { xs: 'flex', md: 'none' },
        position: 'fixed',
        left: '50%',
        transform: goingDown ? 'translate(-50%, 200%)' : 'translateX(-50%)',
        transition: 'transform 200ms ease',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        '&:focus-within': { transform: 'translateX(-50%)' },
        bottom: 'calc(12px + env(safe-area-inset-bottom))',
        zIndex: (theme) => theme.zIndex.appBar,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ bgcolor: T.surface, border: 1, borderColor: T.border, borderRadius: T.radius.pill, p: 0.75 }}>
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <DuncitIconButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              aria-label={t(item.labelKey)}
              aria-current={active ? 'page' : undefined}
              sx={{
                width: 48,
                height: 48,
                color: active ? T.ctaInk : T.ink,
                bgcolor: active ? T.soft : 'transparent',
                '&:hover': { bgcolor: active ? T.soft : T.brandTint },
              }}
            >
              {item.icon}
            </DuncitIconButton>
          );
        })}
      </Stack>
    </Box>
  );
}
