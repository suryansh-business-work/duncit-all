import type { ComponentProps } from 'react';
import { Box, Stack } from '@mui/material';
import CityPhotoHeader from '../ui-standard/CityPhotoHeader';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import HeaderBrand from './HeaderBrand';
import HeaderLocationRow from './HeaderLocationRow';
import HeaderQuickActions from './HeaderQuickActions';

interface Props {
  tagline?: string | null;
  /** The header city's photo (Location › location_image). */
  photoUrl?: string | null;
  location: Omit<ComponentProps<typeof HeaderLocationRow>, 'large'>;
  actions: Omit<ComponentProps<typeof HeaderQuickActions>, 'showSearch' | 'studioSearchPath'>;
}

/**
 * Home's header (the design standard): the admin tagline, large, over the
 * selected city's photo, the bell and the avatar on the right, the city pill
 * below. Home's own search bar sits just under the header, so the header's
 * search button is left out here. Every other page keeps the toolbar header.
 */
export default function HeaderHomeHero({ tagline, photoUrl, location, actions }: Readonly<Props>) {
  return (
    <Box data-testid="header-home-hero" sx={{ width: '100%', maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', boxSizing: 'border-box' }}>
      <CityPhotoHeader photoUrl={photoUrl}>
        <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          {/* The city pill sits right under the tagline, beside the round actions — no row of its own. */}
          <Stack sx={{ alignItems: 'flex-start', gap: 1, flex: '1 1 auto', minWidth: 0 }}>
            <HeaderBrand tagline={tagline} />
            <HeaderLocationRow large {...location} />
          </Stack>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, flex: '0 0 auto' }}>
            <HeaderQuickActions showSearch={false} {...actions} />
          </Stack>
        </Stack>
      </CityPhotoHeader>
    </Box>
  );
}
