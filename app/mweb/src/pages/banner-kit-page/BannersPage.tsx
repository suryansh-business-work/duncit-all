import { useUserInfo } from '../../user-info/useUserInfo';
import PodBannersCard from './PodBannersCard';
import StudioOptionFrame from './StudioOptionFrame';
import type { BannerKitEntity } from './banner-kit-form';

/**
 * Host Options › Banners (/host/banners) and Venue Options › Banners
 * (/venues/banners): Make banners for the pods the host runs next, or the
 * picked venue's. `podsTable`'s host filter is the host's ACCOUNT id, so the
 * host list waits until the account is in.
 */
export default function BannersPage({ entity }: Readonly<{ entity: BannerKitEntity }>) {
  const userId = useUserInfo().me?.user_id ?? '';
  const isVenue = entity === 'VENUE';
  return (
    <StudioOptionFrame
      entity={entity}
      titleKey="mweb.studioOptions.banners"
      hintKey="mweb.studioOptions.bannersHint"
      testId={isVenue ? 'venue-banners-page' : 'host-banners-page'}
    >
      {(venueId) => (
        <PodBannersCard
          key={venueId}
          filter={isVenue ? { field: 'venue_id', value: venueId } : { field: 'host_user_id', value: userId }}
        />
      )}
    </StudioOptionFrame>
  );
}
