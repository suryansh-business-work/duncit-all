import type { ComponentProps } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import HomeFeaturedPods from './HomeFeaturedPods';
import HomeNearbyHeader from './HomeNearbyHeader';
import DiscoverNearbyCard from './DiscoverNearbyCard';

/** Discover pods near you (the map), then the "Happening nearby" title and its rail. With no pod nearby the
 * rail goes, title included — a heading over nothing reads as a broken
 * page. The tour skips its "home-pods" stop while it is absent. Native twin:
 * HappeningNearbySection. The card is a section of its own, the page's
 * section gap apart from the title. */
export default function HomeNearbySection(
  props: Readonly<ComponentProps<typeof HomeFeaturedPods>>,
) {
  const navigate = useNavigate();
  return (
    <Stack spacing={3}>
      <DiscoverNearbyCard onOpen={() => navigate('/discover-nearby')} />
      {props.pods.length > 0 && (
        <Stack spacing={1.5}>
          <HomeNearbyHeader onOpen={() => navigate('/happening-nearby')} />
          <Box data-tour="home-pods">
            <HomeFeaturedPods {...props} />
          </Box>
        </Stack>
      )}
    </Stack>
  );
}
