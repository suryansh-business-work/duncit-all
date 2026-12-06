import { Chip, FormControlLabel, Radio, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { logVendorKey } from '@duncit/verification';
import { useVerificationTranslation } from '@duncit/verification/logs';

import type { KycVendorStatus } from './verification-settings.types';

/** One vendor in the radio list: its name, whether its keys are in, test or live, and what it cannot do. */
export default function VendorChoice({ status }: Readonly<{ status: KycVendorStatus }>) {
  const { t } = useTranslation();
  const { t: tv } = useVerificationTranslation();
  const page = 'onboarding.verificationPage';
  const hintId = `kyc-vendor-${status.vendor}-hint`;
  return (
    <FormControlLabel
      value={status.vendor}
      disabled={!status.configured}
      control={<Radio slotProps={{ input: { 'aria-describedby': status.aadhaar_otp ? undefined : hintId } }} />}
      data-testid={`kyc-vendor-${status.vendor}`}
      label={
        <Stack spacing={0.5} sx={{ py: 0.75 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
            <Typography sx={{ fontWeight: 700 }}>{tv(logVendorKey(status.vendor))}</Typography>
            <Chip size="small" color={status.configured ? 'success' : 'default'} label={status.configured ? t(`${page}.configured`) : t(`${page}.notConfigured`)} />
            {status.configured && <Chip size="small" variant="outlined" label={status.test_mode ? t(`${page}.testMode`) : t(`${page}.liveMode`)} />}
          </Stack>
          {!status.aadhaar_otp && (
            <Typography id={hintId} variant="caption" sx={{ color: 'text.secondary' }}>
              {t(`${page}.noAadhaarOtp`)}
            </Typography>
          )}
        </Stack>
      }
    />
  );
}
