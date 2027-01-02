import { Box, Stack } from '@mui/material';

import { STORE_TOKENS as T } from '../../theme/tokens';
import { AnnouncementBar } from './AnnouncementBar';
import { CartPill } from './CartPill';
import { HomeLink } from './HomeLink';
import { MobileMenuButton } from './mobile-menu';
import { useSearchDisclosure } from './SearchDisclosure';

const BAR_SX = { display: { xs: 'block', md: 'none' }, position: 'sticky', top: 0, zIndex: 2, bgcolor: T.surface, borderBottom: 1, borderColor: T.border } as const;

/** Every phone page's top: logo, search, cart and menu. The strip scrolls away; the row stays. */
export function MobileTopBar() {
  const search = useSearchDisclosure('mobile-top-search');
  return (
    <>
      <Box sx={{ display: { md: 'none' } }}>
        <AnnouncementBar />
      </Box>
      <Box component="header" sx={BAR_SX}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: '4px', px: '16px', py: '10px' }}>
          <HomeLink height={24} />
          <Box sx={{ flexGrow: 1 }} />
          {search.button()}
          <CartPill />
          <MobileMenuButton />
        </Stack>
        {search.row()}
      </Box>
    </>
  );
}
