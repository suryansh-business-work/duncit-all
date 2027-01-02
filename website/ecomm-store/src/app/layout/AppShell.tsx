import { Suspense, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, type Location as RouterLocation } from 'react-router';
import { Box, Link } from '@mui/material';
import { mergeSx, useRouteFocus } from '@duncit/ui';

import { CartDrawer } from '../../components/cart/CartDrawer';
import { Footer } from '../../components/footer';
import { Header, MobileTopBar } from '../../components/header';
import { PageBanners, StoreStrips } from '../../components/banners';
import { OfferPopup } from '../../components/offer-popup';
import { SignInDialog } from '../../components/auth/SignInDialog';
import { PreferencesProvider } from '../../components/preferences';
import { PageSkeleton } from '../../components/PageSkeleton';
import { StoreErrorBoundary } from '../../components/StoreErrorBoundary';
import { visuallyHidden } from '../../lib/a11y';
import { startsFromServer } from '../../lib/hydration';
import { usePageWidth } from '../../lib/usePageWidth';
import { useStoreT } from '../../i18n';
import { CONTENT_SX, SECTION_GAP } from '../../theme/layout';
import { useCart } from '../providers/CartProvider';
import { useWishlist } from '../providers/WishlistProvider';
import { BottomNav } from './BottomNav';
import { LocationPrompt } from './LocationPrompt';
import { OnboardingSplash } from './onboarding';
import { useStoreBranding } from './useStoreBranding';

const MAIN_ID = 'main-content';

/**
 * A full-height column whose main grows, so the footer always ends the page.
 * `overflowX: clip` stops an absolutely positioned element wider than the
 * viewport from adding a horizontal scrollbar, without making the page a
 * scroll container, which would break the sticky header.
 */
const ROOT_SX = { display: 'flex', flexDirection: 'column', minHeight: '100dvh', overflowX: 'clip' } as const;

const SKIP_LINK_SX = {
  position: 'absolute',
  left: 8,
  top: -60,
  zIndex: 2000,
  bgcolor: 'background.paper',
  p: 1.5,
  borderRadius: 2,
  '&:focus': { top: 8 },
} as const;

/** Where a page's scroll is kept: by visit, and by address for a page opened from outside, which has no visit of its own. */
export const scrollKey = ({ key, pathname }: Pick<RouterLocation, 'key' | 'pathname'>): string => (key === 'default' ? pathname : key);

/** Announces cart and wishlist changes to screen readers without moving focus. */
function LiveRegion() {
  const { announcement: cartNews } = useCart();
  const { announcement: wishNews } = useWishlist();
  return (
    <Box aria-live="polite" role="status" sx={visuallyHidden}>
      {cartNews} {wishNews}
    </Box>
  );
}

/**
 * Skip link, header, the routed page, footer, and the overlays every page
 * shares. The preferences sidebar wraps it all, so the header, the phone menu
 * and the footer open the same drawer.
 */
export function AppShell() {
  const { t } = useStoreT();
  const { pathname } = useLocation();
  const { backgroundSx } = useStoreBranding();
  const mainRef = useRef<HTMLElement>(null);
  useRouteFocus(mainRef);
  usePageWidth();
  const isHome = pathname === '/';
  // A server-rendered page is drawn without a Suspense boundary round it: React
  // hydrates a boundary's content in a pass after the shell, and by then the
  // shopper's own theme may have changed it. Later pages load inside the
  // router's transitions, which keep the current page up meanwhile; a page the
  // browser draws from scratch still gets the loader.
  const [withBoundary] = useState(() => !startsFromServer());
  const page = (
    <Box sx={{ ...CONTENT_SX, pt: isHome ? { xs: '12px', md: '32px' } : { xs: '18px', md: '28px' }, pb: { xs: '40px', md: '80px' } }}>
      <StoreErrorBoundary resetKey={pathname}>
        <PageBanners position="TOP" />
        <Outlet />
        <PageBanners position="BOTTOM" />
      </StoreErrorBoundary>
    </Box>
  );
  return (
    <PreferencesProvider>
      <Box sx={mergeSx(ROOT_SX, backgroundSx)}>
        <Link href={`#${MAIN_ID}`} sx={SKIP_LINK_SX}>
          {t('ecommStore.common.skipToContent')}
        </Link>
        <StoreStrips />
        <Header />
        <MobileTopBar />
        <Box component="main" id={MAIN_ID} ref={mainRef} tabIndex={-1} sx={{ outline: 'none', flexGrow: 1, minHeight: '60vh' }}>
          {withBoundary ? <Suspense fallback={<Box sx={{ ...CONTENT_SX, pt: '28px' }}><PageSkeleton of="shelf" /></Box>}>{page}</Suspense> : page}
        </Box>
        <Footer />
        <BottomNav />
        <CartDrawer />
        <SignInDialog />
        <LiveRegion />
        <LocationPrompt />
        <OfferPopup />
        <OnboardingSplash />
        <ScrollRestoration getKey={scrollKey} />
      </Box>
    </PreferencesProvider>
  );
}
