import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

/**
 * What the Tech portal still lacks before bank checks and payouts can run
 * (e.g. RAZORPAYX_ACCOUNT_NUMBER). Nothing when the setup is complete.
 */
export default function PayoutSetupAlert({ missing }: Readonly<{ missing: readonly string[] }>) {
  const { t } = useTranslation();
  if (missing.length === 0) return null;
  return (
    <Alert severity="warning" sx={{ mb: 2 }} data-testid="payout-setup-missing">
      {t('finance.userPayoutCycles.setupMissing', { vars: { missing: missing.join(', ') } })}
    </Alert>
  );
}
