import type { ComponentProps } from 'react';
import { Box, Stack } from '@mui/material';
import CityPhotoHeader from '../ui-standard/CityPhotoHeader';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import HeaderBrand from './HeaderBrand';
import HeaderLocationRow from './HeaderLocationRow';
import HeaderQuickActions from './HeaderQuickActions';

interface Props {
  logoUrl?: string | null;
  appName?: string | null;
  tagline?: string | null;
  /** The header city's photo (Location › location_image). */
  photoUrl?: string | null;
  location: Omit<ComponentProps<typeof HeaderLocationRow>, 'large'>;
  actions: Omit<ComponentProps<typeof HeaderQuickActions>, 'showSearch' | 'studioSearchPath'>;
}

/**
 * Home's header (the design standard): the wordmark and tagline over the
 * selected city's photo, the bell and the avatar on the right, the city pill
 * below. Home's own search bar sits just under the header, so the header's
 * search button is left out here. Every other page keeps the toolbar header.
 */
export default function HeaderHomeHero({ logoUrl, appName, tagline, photoUrl, location, actions }: Readonly<Props>) {
  return (
    <Box data-testid="header-home-hero" sx={{ width: '100%', maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', boxSizing: 'border-box' }}>
      <CityPhotoHeader photoUrl={photoUrl}>
        <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <HeaderBrand logoUrl={logoUrl} appName={appName} tagline={tagline} />
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, flex: '0 0 auto' }}>
            <HeaderQuickActions showSearch={false} {...actions} />
          </Stack>
        </Stack>
        <Box sx={{ mt: 1.75 }}>
          <HeaderLocationRow large {...location} />
        </Box>
      </CityPhotoHeader>
    </Box>
  );
}
