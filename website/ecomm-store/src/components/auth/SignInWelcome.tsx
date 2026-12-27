import { Box, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

const PERKS = ['ecommStore.auth.perkOrders', 'ecommStore.auth.perkWishlist', 'ecommStore.auth.perkAddresses'] as const;

/** Beside the sign-in form on a desktop: what an account is for, over two of the store's pets. */
export function SignInWelcome() {
  const { t } = useStoreT();
  return (
    <Stack sx={{ display: { xs: 'none', md: 'flex' }, bgcolor: T.brandTint, p: '40px', pb: 0, justifyContent: 'space-between', gap: '24px' }}>
      <Box>
        <Typography component="p" sx={{ typography: 'h2', fontSize: '2.125rem' }}>
          {t('ecommStore.auth.welcome')}
        </Typography>
        <Typography sx={{ mt: '10px', color: T.muted }}>{t('ecommStore.auth.pitch')}</Typography>
        <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: '20px', gap: '10px' }}>
          {PERKS.map((key) => (
            <Stack component="li" key={key} direction="row" sx={{ gap: '10px' }}>
              <CheckRoundedIcon fontSize="small" sx={{ color: T.ctaInk, mt: '2px' }} aria-hidden />
              {t(key)}
            </Stack>
          ))}
        </Stack>
      </Box>
      <StoreImage src="/store-art/community-host.webp" alt="" width={320} height={347} sx={{ maxHeight: 260, objectPosition: 'bottom' }} />
    </Stack>
  );
}
