import { Stack } from '@mui/material';
import AccessibilityNewRoundedIcon from '@mui/icons-material/AccessibilityNewRounded';
import { DuncitButton } from '@duncit/buttons';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';
import { CookiePreferencesButton, usePreferencesDrawer } from '../preferences';
import { PaymentBadges } from './PaymentBadges';

/** The accessibility and cookie controls, and the accepted payment marks. */
export function FooterBottom() {
  const { t } = useStoreT();
  const { payment_badges: badges } = useStoreSettings();
  const { openPreferences } = usePreferencesDrawer();
  return (
    <Stack spacing={2} direction={{ xs: 'column', md: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { md: 'center' } }}>
      <Stack direction="row" sx={{ gap: '8px', flexWrap: 'wrap', ml: '-18px' }}>
        <DuncitButton
          color="inherit"
          startIcon={<AccessibilityNewRoundedIcon />}
          aria-haspopup="dialog"
          onClick={openPreferences}
          data-testid="footer-accessibility"
        >
          {t('ecommStore.footer.accessibility')}
        </DuncitButton>
        <CookiePreferencesButton />
      </Stack>
      <PaymentBadges badges={badges} />
    </Stack>
  );
}
