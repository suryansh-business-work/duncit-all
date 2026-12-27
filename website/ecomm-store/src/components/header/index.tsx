import { Link as RouterLink } from 'react-router';
import { AppBar, Badge, Box, Link, Stack } from '@mui/material';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';

import { useCart } from '../../app/providers/CartProvider';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { useWishlist } from '../../app/providers/WishlistProvider';
import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { CONTENT_SX } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { CircleButton, PLAIN_ICON_SX } from '../CircleButton';
import { DeliverToPill } from '../DeliverToPill';
import { usePreferencesDrawer } from '../preferences';
import { StoreLogo } from '../StoreLogo';
import { AccountMenu } from './AccountMenu';
import { AnnouncementBar } from './AnnouncementBar';
import { COUNT_BADGE_SX, HeaderAction } from './HeaderAction';
import { MobileMenuButton } from './mobile-menu';
import { NavRow } from './NavRow';
import { SearchForm } from './search-form';

/** The round cart button with its count; opens the cart drawer (phone headers). */
export function CartButton() {
  const { t } = useStoreT();
  const { cart, setDrawerOpen } = useCart();
  const itemCount = cart?.item_count ?? 0;
  return (
    <CircleButton aria-label={t('ecommStore.header.cart', { count: itemCount })} aria-haspopup="dialog" onClick={() => setDrawerOpen(true)} sx={PLAIN_ICON_SX}>
      <Badge badgeContent={itemCount > 0 ? itemCount : undefined} sx={COUNT_BADGE_SX}>
        <ShoppingBagOutlinedIcon />
      </Badge>
    </CircleButton>
  );
}

export function HomeLink({ height }: Readonly<{ height?: number }>) {
  const { t } = useStoreT();
  const { store_name: storeName } = useStoreSettings();
  return (
    <Link component={RouterLink} to={paths.home} aria-label={t('ecommStore.header.home', { vars: { name: storeName } })} sx={{ flexShrink: 0, display: 'block' }}>
      <StoreLogo height={height} />
    </Link>
  );
}

/** Preferences, account, wishlist and cart: each an icon over its caption. */
function HeaderActions() {
  const { t } = useStoreT();
  const { count: savedCount } = useWishlist();
  const { cart, setDrawerOpen } = useCart();
  const { openPreferences } = usePreferencesDrawer();
  const itemCount = cart?.item_count ?? 0;
  const prefsLabel = t('ecommStore.prefs.button');
  return (
    <Stack direction="row" spacing="4px" sx={{ flexShrink: 0, mr: '-12px' }}>
      <HeaderAction icon={<TuneRoundedIcon />} caption={prefsLabel} aria-label={prefsLabel} aria-haspopup="dialog" onClick={openPreferences} testId="header-preferences" />
      <AccountMenu />
      <HeaderAction
        icon={<FavoriteBorderIcon />}
        caption={t('ecommStore.header.wishlistCaption')}
        aria-label={t('ecommStore.header.wishlist', { count: savedCount })}
        to={paths.wishlist}
        badge={savedCount}
        testId="header-wishlist"
      />
      <HeaderAction
        icon={<ShoppingBagOutlinedIcon />}
        caption={t('ecommStore.header.cartCaption')}
        aria-label={t('ecommStore.header.cart', { count: itemCount })}
        aria-haspopup="dialog"
        onClick={() => setDrawerOpen(true)}
        badge={itemCount}
        testId="header-cart"
      />
    </Stack>
  );
}

/** Desktop: logo, delivery pincode, the wide search, labelled actions; then the nav row. */
export function Header() {
  return (
    <AppBar
      position="sticky"
      color="inherit"
      elevation={0}
      sx={{ display: { xs: 'none', md: 'block' }, bgcolor: T.page }}
    >
      <AnnouncementBar />
      <Box sx={CONTENT_SX}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: '32px', height: 88 }}>
          <HomeLink height={36} />
          <DeliverToPill />
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <SearchForm id="header-search" />
          </Box>
          <HeaderActions />
        </Stack>
        <NavRow />
      </Box>
    </AppBar>
  );
}

/** Sign in, or the account page once signed in: the phone header's person icon. */
function AccountButton() {
  const { t } = useStoreT();
  const { signedIn, openSignIn } = useStoreSession();
  if (signedIn) {
    return (
      <CircleButton to={paths.account} aria-label={t('ecommStore.header.account')} sx={PLAIN_ICON_SX}>
        <PersonOutlineRoundedIcon />
      </CircleButton>
    );
  }
  return (
    <CircleButton aria-label={t('ecommStore.auth.signIn')} aria-haspopup="dialog" onClick={openSignIn} sx={PLAIN_ICON_SX}>
      <PersonOutlineRoundedIcon />
    </CircleButton>
  );
}

/** Every phone page's top: the menu and logo, the delivery pin, account and cart, then search. The announcement scrolls away; the rest stays. */
export function MobileTopBar() {
  return (
    <>
      <Box sx={{ display: { md: 'none' } }}>
        <AnnouncementBar />
      </Box>
      <Box component="header" sx={{ display: { xs: 'block', md: 'none' }, position: 'sticky', top: 0, zIndex: 2, bgcolor: T.page }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: '4px', px: '20px', pt: '8px' }}>
          <MobileMenuButton />
          <HomeLink height={24} />
          <Box sx={{ flexGrow: 1 }} />
          <DeliverToPill />
          <AccountButton />
          <CartButton />
        </Stack>
        <Box sx={{ px: '20px', pt: '8px', pb: '12px' }}>
          <SearchForm id="mobile-top-search" />
        </Box>
      </Box>
    </>
  );
}
