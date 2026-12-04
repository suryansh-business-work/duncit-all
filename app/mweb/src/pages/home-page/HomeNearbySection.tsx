import type { ComponentProps } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import HomeFeaturedPods from './HomeFeaturedPods';
import HomeNearbyHeader from './HomeNearbyHeader';
import DiscoverNearbyCard from './DiscoverNearbyCard';
import { UI } from '../../components/ui-standard';

type Props = ComponentProps<typeof HomeFeaturedPods> & {
  /** The header's area and city, for the Discover card's place line. */
  placeLabel?: string;
};

/** Discover pods near you (the map), then the "Happening nearby" title and its
 * rail. With no pod nearby the rail goes, title included — a heading over
 * nothing reads as a broken page. The tour skips its "home-pods" stop while it
 * is absent. The card closes Home's top group; the section under it starts a
 * section gap below, as on native. Native twin: HappeningNearbySection. */
export default function HomeNearbySection({ placeLabel, ...props }: Readonly<Props>) {
  const navigate = useNavigate();
  return (
    <Stack spacing={UI.sectionGap}>
      <DiscoverNearbyCard placeLabel={placeLabel} onOpen={() => navigate('/discover-nearby')} />
      {props.pods.length > 0 && (
        <Stack spacing={1}>
          <HomeNearbyHeader onOpen={() => navigate('/happening-nearby')} />
          <Box data-tour="home-pods">
            <HomeFeaturedPods {...props} />
          </Box>
        </Stack>
      )}
    </Stack>
  );
}
