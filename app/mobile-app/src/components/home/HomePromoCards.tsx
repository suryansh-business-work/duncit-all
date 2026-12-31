import { XStack } from 'tamagui';

import { HomeSection } from '@/components/home/HomeSection';
import { AIRY_SPACE, PhotoTile } from '@/components/ui-standard';
import { useBrandingAppearance } from '@/hooks/useBrandingAppearance';
import { useDetailNav } from '@/hooks/useDetailNav';
import { useTranslation } from '@/hooks/useTranslation';

const EARN_PHOTO = require('../../../assets/home/earn.jpg') as number;
const HOST_PHOTO = require('../../../assets/home/host.jpg') as number;
const MAP_PHOTO = require('../../../assets/home/map.jpg') as number;

interface Props {
  isHost: boolean;
  onCreatePod: () => void;
  /** The Earn hub: hosting (for a non-host), venues, brands and freelancing. */
  onOpenEarn: () => void;
}

/** The admin's picture for a tile, else the one the app ships with. */
const photoOf = (url: string | null | undefined, bundled: number) => {
  const own = url?.trim();
  return own ? { uri: own } : bundled;
};

/**
 * "Do more on Duncit", right above Previous pods: the map, hosting and earning
 * as three photo tiles. Hosts go straight to pod creation; everyone else is
 * invited into the Earn hub. mWeb twin: HomePromoCards.
 */
export function HomePromoCards({ isHost, onCreatePod, onOpenEarn }: Readonly<Props>) {
  const { t } = useTranslation();
  const { openDiscoverNearby } = useDetailNav();
  const branding = useBrandingAppearance();
  return (
    <HomeSection testID="home-promo-cards" title={t('mweb.home.doMore')}>
      <XStack paddingHorizontal={AIRY_SPACE.gutter} gap={AIRY_SPACE.title}>
        <PhotoTile
          testID="discover-nearby-open"
          label={t('discoverNearby.entryTitle')}
          icon="map"
          image={photoOf(branding?.home_discover_card_image_url, MAP_PHOTO)}
          onPress={openDiscoverNearby}
        />
        <PhotoTile
          testID="host-cta-button"
          label={isHost ? t('mweb.home.hostCtaTitle') : t('mweb.home.becomeHostCtaTitle')}
          icon="mic-none"
          image={photoOf(branding?.home_host_cta_image_url, HOST_PHOTO)}
          onPress={isHost ? onCreatePod : onOpenEarn}
        />
        <PhotoTile
          testID="home-earn-card"
          label={t('mweb.meta.earn.title')}
          icon="volunteer-activism"
          image={EARN_PHOTO}
          onPress={onOpenEarn}
        />
      </XStack>
    </HomeSection>
  );
}
