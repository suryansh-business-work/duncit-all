import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import HostCtaBanner from './HostCtaBanner';
import DiscoverNearbyCard from './DiscoverNearbyCard';
import { UI } from '../../components/ui-standard';

interface Props {
  isHost: boolean;
  /** Admin › Branding's host card picture. */
  hostImageUrl?: string;
  /** The header's area and city, for the Discover card's place line. */
  placeLabel?: string;
}

/**
 * Home's two feature cards, one cluster right above Previous pods: "Host your
 * own pod", then "Discover pods near you". Native twin: HomePromoCards.
 */
export default function HomePromoCards({ isHost, hostImageUrl, placeLabel }: Readonly<Props>) {
  const navigate = useNavigate();
  return (
    <Stack spacing={UI.innerGap} data-testid="home-promo-cards">
      <HostCtaBanner
        isHost={isHost}
        imageUrl={hostImageUrl}
        onCreatePod={() => navigate('/create-pod')}
        onBecomeHost={() => navigate('/earn')}
      />
      <DiscoverNearbyCard placeLabel={placeLabel} onOpen={() => navigate('/discover-nearby')} />
    </Stack>
  );
}
