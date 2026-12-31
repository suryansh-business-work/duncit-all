import { StudioHome } from '@/studio/StudioHome';

/** /venues/options */
export function VenueOptionsScreen() {
  return <StudioHome mode="VENUE" testID="venue-options-screen" />;
}

/** /host/options */
export function HostOptionsScreen() {
  return <StudioHome mode="HOST" testID="host-options-screen" />;
}

/** /clubs/options */
export function ClubOptionsScreen() {
  return <StudioHome mode="CLUB" testID="club-options-screen" />;
}

/** /products/options — behind the product flag, like the brand dashboard. */
export function BrandOptionsScreen() {
  return <StudioHome mode="ECOMM" testID="brand-options-screen" />;
}
