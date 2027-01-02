import { AppBar, Box, Stack } from '@mui/material';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';

import { useWishlist } from '../../app/providers/WishlistProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { CONTENT_SX } from '../../theme/layout';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { AccountMenu } from './AccountMenu';
import { AnnouncementBar } from './AnnouncementBar';
import { CartPill } from './CartPill';
import { HeaderAction } from './HeaderAction';
import { HomeLink } from './HomeLink';
import { NavRow } from './NavRow';
import { useSearchDisclosure } from './SearchDisclosure';
import { SearchForm } from './search-form';

const BAR_SX = { display: { xs: 'none', md: 'block' }, bgcolor: T.surface, borderBottom: 1, borderColor: T.border } as const;

/** Desktop: the strip, then one row with the logo, the menu, search, wishlist, account and cart. */
export function Header() {
  const { t } = useStoreT();
  const { count: savedCount } = useWishlist();
  const search = useSearchDisclosure('header-search-row');
  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={BAR_SX}>
      <AnnouncementBar />
      <Box sx={CONTENT_SX}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: '24px', py: '16px' }}>
          <HomeLink height={30} />
          <NavRow />
          <Stack direction="row" sx={{ alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <Box sx={{ width: 240, display: { md: 'none', lg: 'block' } }}>
              <SearchForm id="header-search" compact />
            </Box>
            {search.button({ display: { lg: 'none' } })}
            <HeaderAction
              icon={<FavoriteBorderRoundedIcon />}
              aria-label={t('ecommStore.header.wishlist', { count: savedCount })}
              to={paths.wishlist}
              badge={savedCount}
              testId="header-wishlist"
            />
            <AccountMenu />
            <CartPill testId="header-cart" />
          </Stack>
        </Stack>
      </Box>
      {search.row({ display: { lg: 'none' } })}
    </AppBar>
  );
}
