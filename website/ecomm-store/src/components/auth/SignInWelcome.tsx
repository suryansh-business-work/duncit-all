import { Box, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

const PERKS = ['ecommStore.auth.perkOrders', 'ecommStore.auth.perkWishlist', 'ecommStore.auth.perkAddresses'] as const;

const PANEL_SX = {
  bgcolor: T.brandTint,
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr) 150px', md: 'minmax(0, 1fr)' },
  gridTemplateRows: { md: '1fr auto' },
  columnGap: '12px',
  rowGap: '24px',
  p: { xs: '20px', md: '40px' },
  pr: { xs: '24px', md: '40px' },
  pt: { xs: '28px' },
} as const;

/** The two pets stand on the panel's floor: beside the words on a phone, under them on a desktop. */
const PETS_SX = { alignSelf: 'end', mb: { xs: '-20px', md: '-40px' }, mt: { xs: '20px', md: 0 } } as const;

/** What an account is for, with two of the store's pets: over the sign-in form on a phone, beside it on a desktop. */
export function SignInWelcome() {
  const { t } = useStoreT();
  return (
    <Box sx={PANEL_SX} data-testid="sign-in-welcome">
      <Box sx={{ alignSelf: { xs: 'center', md: 'start' } }}>
        <Typography component="p" sx={{ typography: 'h2', fontSize: { xs: '1.625rem', md: '2.125rem' }, lineHeight: 1.1 }}>
          {t('ecommStore.auth.welcome')}
        </Typography>
        <Typography sx={{ mt: '8px', color: T.muted, fontSize: { xs: '0.9375rem', md: '1rem' } }}>{t('ecommStore.auth.pitch')}</Typography>
        <Stack component="ul" sx={{ display: { xs: 'none', md: 'flex' }, listStyle: 'none', p: 0, m: 0, mt: '20px', gap: '10px' }}>
          {PERKS.map((key) => (
            <Stack component="li" key={key} direction="row" sx={{ gap: '10px' }}>
              <CheckRoundedIcon fontSize="small" sx={{ color: T.ctaInk, mt: '2px' }} aria-hidden />
              {t(key)}
            </Stack>
          ))}
        </Stack>
      </Box>
      <Box sx={PETS_SX}>
        <StoreImage src="/store-art/hero-home.webp" alt="" width={363} height={270} eager sx={{ objectPosition: 'bottom' }} />
      </Box>
    </Box>
  );
}
