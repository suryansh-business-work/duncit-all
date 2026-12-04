import BannerKitCard from './BannerKitCard';
import StudioOptionFrame from './StudioOptionFrame';
import type { BannerKitEntity } from './banner-kit-form';

/**
 * Host Options › Banner Kit (/host/banner-kit) and Venue Options › Banner Kit
 * (/venues/banner-kit): what the signed-in host's — or the picked venue's —
 * pod banners are made from. A host's kit is always their own profile.
 */
export default function BannerKitPage({ entity }: Readonly<{ entity: BannerKitEntity }>) {
  const isVenue = entity === 'VENUE';
  return (
    <StudioOptionFrame
      entity={entity}
      titleKey="mweb.studioOptions.bannerKit"
      hintKey={isVenue ? 'mweb.studioOptions.venueBannerKitHint' : 'mweb.studioOptions.hostBannerKitHint'}
      testId={isVenue ? 'venue-banner-kit-page' : 'host-banner-kit-page'}
    >
      {(venueId) => <BannerKitCard key={venueId} entity={entity} venueId={venueId} />}
    </StudioOptionFrame>
  );
}
