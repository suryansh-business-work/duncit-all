import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import MicNoneRoundedIcon from '@mui/icons-material/MicNoneRounded';
import VolunteerActivismOutlinedIcon from '@mui/icons-material/VolunteerActivismOutlined';
import earnPhoto from '../../assets/home/earn.jpg';
import hostPhoto from '../../assets/home/host.jpg';
import mapPhoto from '../../assets/home/map.jpg';
import { AIRY, PhotoTile } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';
import HomeSection from './HomeSection';
import { useDiscoverCardImage } from './useBrandingImage';
import { useHostCtaImage } from './useHostCtaImage';

/**
 * "Do more on Duncit", right above Previous pods: the map, hosting and earning
 * as three photo tiles, each with the admin's picture when one is set. Hosts go
 * straight to pod creation; everyone else is invited into the Earn hub. Native
 * twin: HomePromoCards.
 */
export default function HomePromoCards({ isHost }: Readonly<{ isHost: boolean }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mapImage = useDiscoverCardImage() ?? mapPhoto;
  const hostImage = useHostCtaImage() ?? hostPhoto;
  return (
    <HomeSection testId="home-promo-cards" title={t('mweb.home.doMore')}>
      <Stack direction="row" spacing={AIRY.title}>
        <PhotoTile
          testId="discover-nearby-card-open"
          label={t('discoverNearby.entryTitle')}
          icon={MapOutlinedIcon}
          image={mapImage}
          onClick={() => navigate('/discover-nearby')}
        />
        <PhotoTile
          testId="host-cta-banner-button"
          label={isHost ? t('mweb.home.hostCtaTitle') : t('mweb.home.becomeHostCtaTitle')}
          icon={MicNoneRoundedIcon}
          image={hostImage}
          onClick={() => navigate(isHost ? '/create-pod' : '/earn')}
        />
        <PhotoTile
          testId="home-earn-card"
          label={t('mweb.meta.earn.title')}
          icon={VolunteerActivismOutlinedIcon}
          image={earnPhoto}
          onClick={() => navigate('/earn')}
        />
      </Stack>
    </HomeSection>
  );
}
