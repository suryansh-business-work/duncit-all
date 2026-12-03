import { PodBannersCard } from '@/components/banner-kit/PodBannersCard';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import { HostStudioFrame } from './BannerKitScreens';

/**
 * Host Options → Banners (/host/banners): Make banners for the pods the
 * signed-in host runs next. `podsTable`'s host filter is the host's ACCOUNT
 * id, so the list waits until the account is in (Partner HostBannersPage).
 */
export function HostBannersScreen() {
  const { t } = useTranslation();
  const userId = useMe().data?.me?.user_id ?? '';
  return (
    <HostStudioFrame
      title={t('mweb.studioOptions.banners')}
      hint={t('mweb.studioOptions.bannersHint')}
      testID="host-banners-screen"
    >
      <PodBannersCard filter={{ field: 'host_user_id', value: userId }} />
    </HostStudioFrame>
  );
}

/** Venue Options → Banners (/venues/banners): Make banners for the picked venue's upcoming pods. */
export function VenueBannersScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.banners')}
      hint={t('mweb.studioOptions.bannersHint')}
      testID="venue-banners-screen"
    >
      {(venue) => <PodBannersCard filter={{ field: 'venue_id', value: venue.id }} />}
    </VenueSetupFrame>
  );
}
