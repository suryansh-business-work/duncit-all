import type { ComponentProps } from 'react';
import { Box } from '@mui/material';
import FilterMenu from './FilterMenu';
import HomeSearch from './HomeSearch';

interface Props {
  locationId: string;
  zoneName: string;
  /** No clubs or pods in the city: nothing to search or filter. */
  disabled: boolean;
  filter: Omit<ComponentProps<typeof FilterMenu>, 'inline' | 'locationId' | 'disabled'>;
}

/** Home's search bar with the filter button inside its right end — laid over
 * it, not nested, so each is its own control. Native twin: HomeSearchRow. */
export default function HomeSearchRow({ locationId, zoneName, disabled, filter }: Readonly<Props>) {
  return (
    <Box sx={{ position: 'relative' }}>
      <Box data-tour="home-search">
        <HomeSearch locationId={locationId} zoneName={zoneName} disabled={disabled} />
      </Box>
      <Box data-tour="home-filters" component="span" sx={{ position: 'absolute', top: 4, right: 4, display: 'inline-flex' }}>
        <FilterMenu inline locationId={locationId} disabled={disabled} {...filter} />
      </Box>
    </Box>
  );
}
