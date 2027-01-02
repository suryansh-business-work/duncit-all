import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate, useSearchParams } from 'react-router';
import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import {
  MY_VERIFICATIONS,
  useTranslation as useVerificationTranslation,
  VERIFICATION_OPTIONS,
  VerificationCards,
  VerificationRows,
} from '@duncit/verification/mui';
import { ALL_VERIFICATION_TYPES, VERIFICATION_LABEL_KEYS, type Verification, type VerificationOptions } from '@duncit/verification';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import { SURFACE_SX } from '../../theme';

/**
 * Verification — Identity (one document ≤4 MB), Address (manual residential
 * address), Email (verified by the app), Aadhaar and PAN (number + card), and
 * the bank account / UPI (confirmed by Razorpay's ₹1 check). An admin approves/rejects Identity
 * & Address.
 *
 * The cards come from @duncit/verification/mui — the same implementation the
 * partner console renders, over the same rules the native VerificationScreen
 * reads (rules 27 and 40).
 */
export default function VerificationPage() {
  const { t } = useTranslation();
  const { t: tv } = useVerificationTranslation();
  const navigate = useNavigate();
  // `?check=<TYPE>` is one check's own page; without it the page lists them all.
  const [params, setParams] = useSearchParams();
  const { data, loading, error, refetch } = useQuery<any>(MY_VERIFICATIONS, {
    variables: { types: ALL_VERIFICATION_TYPES },
    fetchPolicy: 'cache-and-network',
  });
  // Which checks the active KYC vendor answers at once. Until it lands (or if it
  // fails) the cards stay on manual review, which always works.
  const { data: optionsData } = useQuery<{ myVerificationOptions: VerificationOptions }>(VERIFICATION_OPTIONS);
  const [snack, setSnack] = useState<string | null>(null);
  const snackRef = useRef<HTMLDivElement>(null);
  // A pinned button's answer can land far below what is on screen.
  useEffect(() => {
    snackRef.current?.scrollIntoView?.({ block: 'center' });
  }, [snack]);

  const onChanged = () => {
    setSnack(tv('verification.submitted'));
    refetch().catch(() => undefined);
  };

  if (loading && !data) {
    return (
      <Stack sx={{ alignItems: 'center', py: 8 }} data-testid="verification-page-loading">
        <CircularProgress />
      </Stack>
    );
  }
  if (error) return <Alert severity="error" data-testid="verification-page-error">{error.message}</Alert>;

  const verifications: Verification[] = data?.myVerifications ?? [];
  const selected = verifications.find((item) => item.type === params.get('check'));
  // These two send a typed form: their own page pins that button, so it keeps room for the bar.
  const pinned = selected?.type === 'ADDRESS' || selected?.type === 'BANK_ACCOUNT';

  return (
    <Stack
      spacing={2.5}
      sx={{ maxWidth: 640, mx: 'auto', width: '100%', pb: pinned ? PINNED_BAR_ROOM : 4, ...RISE_CHILDREN_SX }}
      data-testid="verification-page"
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <DuncitRoundButton
          onClick={() => navigate(-1)}
          aria-label={t('mweb.common.goBack')}
          sx={{ width: 40, height: 40, minWidth: 40, minHeight: 40, bgcolor: 'background.paper', color: 'text.primary' }}
          data-testid="verification-page-back"
        >
          <ArrowBackRoundedIcon />
        </DuncitRoundButton>
        <Typography component="h1" noWrap sx={{ flex: 1, minWidth: 0, fontSize: '1.0625rem', fontWeight: 600 }}>
          {tv(selected ? VERIFICATION_LABEL_KEYS[selected.type] : 'verification.title')}
        </Typography>
      </Stack>

      {selected ? (
        <PinnedActionProvider bar={PinnedBottomBar}>
          <VerificationCards open surfaceSx={SURFACE_SX} items={[selected]} options={optionsData?.myVerificationOptions} onChanged={onChanged} onError={setSnack} />
        </PinnedActionProvider>
      ) : (
        <VerificationRows surfaceSx={SURFACE_SX} items={verifications} onSelect={(check) => setParams({ check })} />
      )}

      {snack && (
        <Alert ref={snackRef} severity="info" onClose={() => setSnack(null)} data-testid="verification-page-snack">
          {snack}
        </Alert>
      )}
    </Stack>
  );
}
