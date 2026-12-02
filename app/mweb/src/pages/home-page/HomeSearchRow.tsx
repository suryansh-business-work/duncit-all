import type { ComponentProps } from 'react';
import { Box, Stack } from '@mui/material';
import FilterMenu from './FilterMenu';
import HomeSearch from './HomeSearch';

interface Props {
  locationId: string;
  zoneName: string;
  /** No clubs or pods in the city: nothing to search or filter. */
  disabled: boolean;
  filter: Omit<ComponentProps<typeof FilterMenu>, 'round' | 'locationId' | 'disabled'>;
}

/** Home's search bar with the round filter button beside it (both 52px in the design standard). */
export default function HomeSearchRow({ locationId, zoneName, disabled, filter }: Readonly<Props>) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      <Box data-tour="home-search" sx={{ flex: 1, minWidth: 0 }}>
        <HomeSearch locationId={locationId} zoneName={zoneName} disabled={disabled} />
      </Box>
      <Box data-tour="home-filters" component="span" sx={{ display: 'inline-flex' }}>
        <FilterMenu round locationId={locationId} disabled={disabled} {...filter} />
      </Box>
    </Stack>
  );
}
