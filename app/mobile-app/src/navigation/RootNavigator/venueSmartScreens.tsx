import { MEMBER_VENUE_SMART_SCREENS } from '@/venueSmart/routes';
import type { VenueSmartStackParamList } from '@/venueSmart/routes';
import { Stack } from './stack';

const VENUE_SMART_ROUTES = Object.keys(
  MEMBER_VENUE_SMART_SCREENS,
) as (keyof VenueSmartStackParamList)[];

/**
 * Venue Smart (Studio → POS counter, Kitchen orders, Tables, Phones and
 * tablets, Cameras, Reports, POS settings) and the screens they open: the
 * same screens Venue Studio shows (app/mobile-app/src/venueSmart). Each checks
 * its own feature flag; each Studio option's screen opens on the venue pick.
 */
export function renderVenueSmartScreens() {
  return (
    <>
      {VENUE_SMART_ROUTES.map((name) => (
        <Stack.Screen key={name} name={name} component={MEMBER_VENUE_SMART_SCREENS[name]} />
      ))}
    </>
  );
}
