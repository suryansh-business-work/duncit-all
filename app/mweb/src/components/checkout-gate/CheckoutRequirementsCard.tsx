import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import type { ContactGate } from './useContactGate';

/** Neither contact is proved: the two ways to prove one, right above Pay. */
export default function CheckoutRequirementsCard({ gate }: Readonly<{ gate: ContactGate }>) {
  const { t } = useTranslation();

  return (
    <Stack
      data-testid="checkout-requirements"
      spacing={1.5}
      sx={{ p: 2, borderRadius: `${radii.lg}px`, border: 1, borderColor: 'warning.main' }}
    >
      <Box>
        <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('mweb.checkout.oneStepTitle')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t(gate.pod ? 'mweb.checkout.oneStepBody' : 'mweb.checkout.oneStepShopBody')}
        </Typography>
      </Box>
      <DuncitButton data-testid="checkout-verify-whatsapp" variant="contained" fullWidth onClick={gate.verifyWhatsapp}>
        {t('mweb.checkout.verifyOnWhatsapp')}
      </DuncitButton>
      <DuncitButton data-testid="checkout-verify-email" variant="outlined" fullWidth onClick={gate.verifyEmail}>
        {t('mweb.checkout.verifyMyEmail')}
      </DuncitButton>
    </Stack>
  );
}
