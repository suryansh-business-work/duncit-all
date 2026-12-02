import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useUserData } from '@duncit/user-context';
import { AppBar, Toolbar } from '@mui/material';
import HeaderGreeting from '../HeaderGreeting';
import HeaderHomeHero from '../HeaderHomeHero';
import HeaderLeading from '../HeaderLeading';
import HeaderQuickActions from '../HeaderQuickActions';
import HeaderToast from '../HeaderToast';
import HeaderVerifyEmail from '../HeaderVerifyEmail';
import LocationDialog from '../LocationDialog';
import SuperCategoryTabs from '../SuperCategoryTabs';
import { useComingSoonPage } from '../../city-launch/useComingSoonPage';
import { useHeaderLocation } from '../useHeaderLocation';
import { useHeaderQueries } from '../useHeaderQueries';
import { isCreatePodRoute } from '../../../app/appLayout';
import SurveyHeaderActions from '../SurveyHeaderActions';
import { useStudioMode } from '../../../StudioModeContext';
import { resolveMode } from '../../../studio-mode';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';
import { useProductVisibility } from '@duncit/app-settings';
import { toolbarSx } from './toolbarSx';

interface AppHeaderProps {
  minimal?: boolean;
  selectedSuperCategory: string;
  onSuperCategoryChange: (slug: string) => void;
  selectedLocationId: string;
  onLocationChange: (id: string) => void;
  selectedZoneName: string;
  onZoneChange: (zone: string) => void;
}

export default function AppHeader({
  minimal = false,
  selectedSuperCategory,
  onSuperCategoryChange,
  selectedLocationId,
  onLocationChange,
  selectedZoneName,
  onZoneChange,
}: Readonly<AppHeaderProps>) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout: ctxLogout } = useUserData();
  // The account menu is its own page (/menu) — opening it is a normal push, so
  // Back returns here and a refresh keeps the user on the menu.
  const openMenu = () => navigate('/menu');
  const { staticData, staticLoading, me, meSettled, placeReady } = useHeaderQueries();
  const [toast, setToast] = useState<{ title?: string; body?: string } | null>(null);
  const { mode: studioMode } = useStudioMode();
  const { visible: showProducts } = useProductVisibility();

  const branding = staticData?.branding;
  const effectiveStudio = resolveMode(studioMode, me?.roles ?? [], { products: showProducts });
  // Home greets the user; every other page skips the greeting. The header's
  // search button shows on every USER-studio page, Home included. The survey
  // header (`minimal`) keeps its greeting — it is all that header says.
  const onHome = pathname === '/';
  // The cart holds products from every super category — nothing to narrow.
  const onCart = pathname === '/cart';
  // The Pod Shop is platform-wide too, and it ships to an address rather than
  // a city: its header shows "Deliver to" in place of the city pill.
  const onShop = pathname === '/shop';
  const isUserStudio = effectiveStudio === 'USER';
  // A "Coming soon" city has nothing for the switch to narrow until it
  // launches, and its waitlist hero speaks for Home — no greeting either.
  const comingSoon = useComingSoonPage(selectedLocationId);
  const showGreeting = minimal || (isUserStudio && onHome && !comingSoon);
  // Home (USER studio, a launched city) gets the photo header; the survey keeps its greeting.
  const homeHero = showGreeting && !minimal;
  // The shared <UserProvider> auto-mounts a global "User data not loaded"
  // dialog when the `me` query fails, so we no longer render a local one
  // here. Keeping `me`/`loading` for the rest of the header's logic.
  const superCats = staticData?.superCategories ?? [];
  const locations = staticData?.locations ?? [];
  const superCategoryValue = selectedSuperCategory || superCats[0]?.slug || '';
  // Mounted with the header — the whole point of the counts is that the role
  // switch never waits on a network round trip to decide where to land.

  // The location default, picker draft and window events. Called before the
  // super-category default below so both defaults land in one commit.
  const loc = useHeaderLocation({
    me,
    meSettled,
    locations,
    selectedLocationId,
    selectedZoneName,
    onLocationChange,
    onZoneChange,
  });

  useEffect(() => {
    if (meSettled && !selectedSuperCategory && superCats.length > 0) {
      onSuperCategoryChange(superCats[0].slug);
    }
  }, [meSettled, superCats, selectedSuperCategory, onSuperCategoryChange]);

  const logout = () => {
    ctxLogout();
  };

  const handleNotifToast = useCallback(
    (t: { title?: string; body?: string } | null) => setToast(t),
    [],
  );
  const actions = { locationId: selectedLocationId, zoneName: selectedZoneName, onToast: handleNotifToast, me, onOpenMenu: openMenu };

  // The page ground, opaque: the content scrolls in its own container below
  // the bar, so a blur here had nothing to blur.
  return (
    <AppBar
      data-testid="app-header"
      position="sticky"
      color="inherit"
      elevation={0}
      sx={{ bgcolor: 'background.default', backgroundImage: 'none', border: 0 }}
    >
      {!minimal && (
        <LocationDialog {...loc.dialog} locations={locations} activeLocationIds={staticData?.activePodLocationIds ?? []} />
      )}
      {homeHero ? (
        <HeaderHomeHero
          logoUrl={branding?.mweb_logo_url}
          appName={branding?.app_name}
          tagline={branding?.home_header_tagline}
          photoUrl={loc.selectedLocation?.location_image}
          location={{
            selectedLocationName: loc.selectedLocation?.location_name,
            selectedZoneName,
            loading: !placeReady,
            hasData: placeReady,
            onOpen: loc.openLocationPicker,
          }}
          actions={actions}
        />
      ) : (
      <Toolbar variant="dense" disableGutters sx={toolbarSx(showGreeting)}>
        <HeaderLeading
          minimal={minimal}
          studio={effectiveStudio}
          // The chip opens the Studio it names — the same page the menu's Studio
          // entry opens; roles are switched there (its tabs) or from the menu.
          onOpenStudio={() => {
            if (effectiveStudio !== 'USER') navigate(STUDIO_OPTIONS_ENTRY[effectiveStudio].path);
          }}
          selectedLocationName={loc.selectedLocation?.location_name}
          selectedZoneName={selectedZoneName}
          placeReady={placeReady}
          onOpenLocation={loc.openLocationPicker}
          deliveryAddress={onShop}
          signedIn={!!me}
          hideLocation={isCreatePodRoute(pathname)}
        />

        {minimal ? (
          <SurveyHeaderActions onLogout={logout} />
        ) : (
          <>
            {/* Round actions: Search · Alerts · avatar with online dot. The
             * cart is a bottom-bar destination, not a header action. */}
            <HeaderQuickActions
              showSearch={isUserStudio}
              studioSearchPath={effectiveStudio === 'USER' ? null : STUDIO_OPTIONS_ENTRY[effectiveStudio].path}
              {...actions}
            />
          </>
        )}
      </Toolbar>
      )}

      {showGreeting && !homeHero && (
        <HeaderGreeting
          tagline={branding?.home_header_tagline}
          firstName={me?.first_name}
        />
      )}

      {!minimal && me?.email && me.is_email_verified === false && (
        <HeaderVerifyEmail onOpen={() => navigate('/profile?verifyEmail=1')} />
      )}

      {!minimal && !comingSoon && !onCart && !onShop && (
        <SuperCategoryTabs
          loading={staticLoading}
          superCats={superCats}
          value={superCategoryValue}
          onChange={onSuperCategoryChange}
        />
      )}

      {!minimal && <HeaderToast toast={toast} onClose={() => setToast(null)} />}
    </AppBar>
  );
}
