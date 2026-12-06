import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import {
  MY_VERIFICATIONS,
  useTranslation,
  VERIFICATION_OPTIONS,
  VerificationCards,
} from '@duncit/verification/mui';
import { ALL_VERIFICATION_TYPES, type Verification, type VerificationOptions } from '@duncit/verification';

/**
 * Verification — Identity (one document ≤4 MB), Address (manual residential
 * address), Email (verified by the app), Aadhaar and PAN (number + card), and
 * the bank account / UPI (confirmed by Razorpay's ₹1 check). An admin approves/rejects Identity
 * & Address.
 *
 * The cards themselves come from @duncit/verification/mui, so this page, mWeb's
 * and the native screen render one implementation of the same three rows.
 */
export default function VerificationPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<any>(MY_VERIFICATIONS, {
    variables: { types: ALL_VERIFICATION_TYPES },
    fetchPolicy: 'cache-and-network',
  });
  // Which checks the active KYC vendor answers at once. Until it lands (or if it
  // fails) the cards stay on manual review, which always works.
  const { data: optionsData } = useQuery<{ myVerificationOptions: VerificationOptions }>(VERIFICATION_OPTIONS);
  const [snack, setSnack] = useState<string | null>(null);

  const onChanged = () => {
    setSnack(t('verification.submitted'));
    refetch().catch(() => undefined);
  };

  if (loading && !data) {
    return (
      <Stack sx={{ alignItems: 'center', py: 8 }}>
        <CircularProgress aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }
  if (error) return <Alert severity="error">{error.message}</Alert>;

  const verifications: Verification[] = data?.myVerifications ?? [];

  return (
    <Stack data-testid="verification-page" spacing={2} sx={{ maxWidth: 640, mx: 'auto', width: '100%', pb: 4 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <VerifiedUserIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700, lineHeight: 1 }}>
            {t('verification.title')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            {t('verification.subtitle')}
          </Typography>
        </Box>
      </Stack>

      <VerificationCards items={verifications} options={optionsData?.myVerificationOptions} onChanged={onChanged} onError={setSnack} />

      {snack && (
        <Alert severity="info" data-testid="verification-page-snack" onClose={() => setSnack(null)}>
          {snack}
        </Alert>
      )}
    </Stack>
  );
}
