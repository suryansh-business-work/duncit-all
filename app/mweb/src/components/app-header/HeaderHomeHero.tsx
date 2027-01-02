import type { ComponentProps } from 'react';
import { Box, Stack } from '@mui/material';
import { AIRY } from '../ui-standard';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import HeaderBrand from './HeaderBrand';
import HeaderLocationRow from './HeaderLocationRow';
import HeaderQuickActions from './HeaderQuickActions';

interface Props {
  tagline?: string | null;
  location: Omit<ComponentProps<typeof HeaderLocationRow>, 'flat'>;
  actions: Omit<ComponentProps<typeof HeaderQuickActions>, 'showSearch' | 'studioSearchPath'>;
}

/**
 * Home's header: the place on the left, the bell and the avatar on the right,
 * and the admin tagline as one quiet line under them. Home's own search bar
 * sits just under the header, so the header's search button is left out here.
 * Every other page keeps the toolbar header. Native twin: HomeHero.
 */
export default function HeaderHomeHero({ tagline, location, actions }: Readonly<Props>) {
  return (
    <Box
      data-testid="header-home-hero"
      sx={{ width: '100%', maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', boxSizing: 'border-box', px: AIRY.gutter, pt: 1 }}
    >
      <Stack direction="row" spacing={2} sx={{ height: 40, alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
          <HeaderLocationRow flat {...location} />
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: '0 0 auto' }}>
          <HeaderQuickActions showSearch={false} {...actions} />
        </Stack>
      </Stack>
      <HeaderBrand tagline={tagline} />
    </Box>
  );
}
