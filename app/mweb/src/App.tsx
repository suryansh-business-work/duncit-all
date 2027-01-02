import { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Box, Container } from '@mui/material';
import RouteScroll from './app/RouteScroll';
import SkipLink from './app/SkipLink';
import { useRouteFocus } from '@duncit/ui';
import RouteMeta from './app/RouteMeta';
import AppHeader from './components/AppHeader';
import AppBottomBar from './components/AppBottomBar';
import BrandFontLoader from './components/BrandFontLoader';
import { useComingSoonPage } from './components/city-launch/useComingSoonPage';
import OpenInAppBanner from './components/OpenInAppBanner';
import { ConsentHost } from './components/consent';
import BootSplash from './components/splash/BootSplash';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';
import { ConfirmProvider } from '@duncit/dialogs';
import { TabSearchDefaultProvider } from '@duncit/tabs';
import { NotifyHost } from './components/notify';
import PodFeedbackPrompt from './components/pod-feedback';
import AppPopupDialog from './components/app-popup';
import AiLimitHost from './components/AiLimitHost';
import DeletionNoticeDialog from './components/DeletionNoticeDialog';
import ChatNewAlerts from './components/chat-state/ChatNewAlerts';
import VenueRequestToast from './components/venue-request-toast';
import { VENUE_TOAST_ROOM } from './components/venue-request-toast/toastRoom';
import AppRoutes from './app/AppRoutes';
import RouteFallback from './app/RouteFallback';
import { AppLocationProvider } from './app/AppLocationContext';
import { AIRY } from './components/ui-standard/layout';
import {
  APP_SHELL_MAX_WIDTH, MAIN_CONTENT_ID, bottomNavReserve, isFullHeightRoute, isHostCreatePodRoute,
  isPodShopRoute,
  ownsScreen, pageKey,
  pageTopPadding,
} from './app/appLayout';
import { useActivePing } from './app/useActivePing';
import { useClickstreamTracking } from './app/useClickstreamTracking';
import { useHapticFeedback } from './app/useHapticFeedback';
import { useArrivals } from './app/useArrivals';
import { useBrandingAssets } from './hooks/useBrandingAssets';
import { useDynamicFavicon } from './hooks/useDynamicFavicon';
import { StatusUploadProvider } from './components/status-upload/StatusUploadProvider';
import CartProviders from './components/cart/CartProviders';
import { TourProvider } from './tours/TourContext';
import { TourRunner } from './tours/TourRunner';

/** Height the app-install bar reserves at the bottom (0 when it is not shown). */
const APP_BANNER_CONTENT_OFFSET = 'var(--duncit-app-banner-offset, 0px)';

export default function App() {
  const isAuthed = !!localStorage.getItem('token');
  const [superCategory, setSuperCategory] = useState('');
  const [locationId, setLocationId] = useState('');
  const [zoneName, setZoneName] = useState('');
  const location = useLocation();
  const fullBleed = location.pathname.startsWith('/explore');
  const isSignupSurvey = location.pathname.startsWith('/signup-survey');
  // The account menu owns the whole viewport (it carries its own title + ✕),
  // exactly like the full-screen drawer it replaced. A trailing slash still
  // resolves to the same route, so normalise before comparing.
  const isMenu = location.pathname === '/menu' || location.pathname === '/menu/';
  const bare = ownsScreen(location.pathname);
  // The menu and the Pod Shop screens draw to the edges: no page gutter.
  const edgeToEdge = isMenu || isPodShopRoute(location.pathname);
  const showAppHeader = isAuthed && !bare;
  const comingSoon = useComingSoonPage(locationId);
  const showBottomNav = isAuthed && !isSignupSurvey && !bare && !comingSoon && !isHostCreatePodRoute(location.pathname);
  const navPadBottom = bottomNavReserve(showBottomNav, location.pathname);
  const contentPadBottom = fullBleed ? 0 : `calc(${navPadBottom} + ${APP_BANNER_CONTENT_OFFSET} + ${VENUE_TOAST_ROOM})`;

  const mainRef = useRef<HTMLElement>(null);
  useRouteFocus(mainRef);

  const { faviconUrl } = useBrandingAssets();
  useDynamicFavicon(faviconUrl);

  useActivePing(location.pathname, superCategory);
  // Product analytics for every visitor, signed in or not (consent-gated inside).
  useClickstreamTracking({
    path: `${location.pathname}${location.search}`,
    superCategory,
  });
  useHapticFeedback(isAuthed);
  // Only does anything for a visitor a duncit.com link or a campaign's push brought here.
  useArrivals(isAuthed);

  return (
    <TabSearchDefaultProvider searchable={false}>
    <ConfirmProvider>
    <StatusUploadProvider>
    <CartProviders signedIn={isAuthed}>
    <TourProvider>
    <Box
      data-testid="app-shell"
      sx={isAuthed ? {
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'transparent',
      } : undefined}
    >
      <SkipLink />
      <BootSplash />
      <OfflineBanner />
      {showAppHeader && (
        <AppHeader
          minimal={isSignupSurvey}
          selectedSuperCategory={superCategory}
          onSuperCategoryChange={setSuperCategory}
          selectedLocationId={locationId}
          onLocationChange={setLocationId}
          selectedZoneName={zoneName}
          onZoneChange={setZoneName}
        />
      )}
      <Container
        id="main-scroll"
        maxWidth={false}
        disableGutters
        sx={{
          width: '100%',
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          position: 'relative',
          // The menu keeps the gutters at 0 (edge-to-edge, like the drawer it
          // replaced and like its native twin) but still scrolls, so it cannot
          // ride the `fullBleed` flag — that also hides the overflow.
                    // The one page gutter (`spacing.screen`) at every width; pages add none of their own.
                    px: fullBleed || edgeToEdge ? 0 : AIRY.gutter,
          ...(isAuthed && {
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflowY: fullBleed ? 'hidden' : 'auto',
            scrollPaddingBottom: showBottomNav ? navPadBottom : undefined,
          }),
                    pt: fullBleed || edgeToEdge
                        ? 0 : pageTopPadding(location.pathname),
          pb: fullBleed ||
                      edgeToEdge || isFullHeightRoute(location.pathname) ? 0 : 2,
        }}
      >
        <RouteScroll />
        <RouteMeta />
        {/* The boundary sits ABOVE the keyed wrapper on purpose. React Router
            runs every navigation as a transition, and a transition only keeps
            the current page on screen while the next page's chunk loads if the
            boundary it suspends into is already showing content. Inside the
            keyed wrapper the boundary was brand new on every navigation, so it
            swapped the page for a spinner each time. The key still hands every
            page a fresh tree. */}
        <Suspense fallback={<RouteFallback />}>
        <Box
          key={`${pageKey(location.pathname)}-${superCategory}-${locationId}-${zoneName}`}
          component="main"
          id={MAIN_CONTENT_ID}
          ref={mainRef}
          tabIndex={-1}
          sx={{
            flex: 1,
            minHeight: 0,
            boxSizing: 'border-box',
            pb: contentPadBottom,
            animation: 'duncit-soft-enter 180ms ease-out both',
          }}
        >
          <ErrorBoundary>
            <AppLocationProvider locationId={locationId} zoneName={zoneName}>
              <AppRoutes superCategory={superCategory} locationId={locationId} zoneName={zoneName} />
            </AppLocationProvider>
          </ErrorBoundary>
          {/* The wrapper above is a flex item with a pinned height, so its
              padding-bottom only shrinks the box a full-height page (chat) is
              measured against — a page taller than the viewport overflows past
              it and the padding adds nothing to the scroll length. This spacer
              rides after the routed page in normal flow, so every scrolling
              page ends on the same reserved strip instead of under the bar. */}
          <Box aria-hidden sx={{ height: contentPadBottom }} />
        </Box>
        </Suspense>
      </Container>
      {showBottomNav && <AppBottomBar />}
      {isAuthed && <PodFeedbackPrompt />}
      {isAuthed && <AppPopupDialog />}
      {isAuthed && <DeletionNoticeDialog />}
      {isAuthed && <ChatNewAlerts />}
      {isAuthed && <VenueRequestToast />}
                {isAuthed && <AiLimitHost />}
      <OpenInAppBanner />
      <ConsentHost isAuthed={isAuthed} />
      <BrandFontLoader />
      <NotifyHost />
    </Box>
    <TourRunner />
    </TourProvider>
    </CartProviders>
    </StatusUploadProvider>
    </ConfirmProvider>
    </TabSearchDefaultProvider>
  );
}
