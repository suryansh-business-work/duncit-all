import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useOtpTimer } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { ACCOUNT_DELETION_REVOKE_REASON, releaseSessionRevoked } from '@duncit/user-core';
import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import DeleteForeverIcon from '@mui/icons-material/DeleteForeverOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRightRounded';
import { DuncitButton } from '@duncit/buttons';
import IconDisc from './IconDisc';
import ConfirmDialog from '../../components/ConfirmDialog';
import DeleteAccountDialog from './DeleteAccountDialog';
import DeletionSubmittedDialog from './DeletionSubmittedDialog';
import { parseApiError } from '../../utils/parseApiError';
import { formatDate } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import {
  ACCOUNT_DELETION_SETTINGS,
  CANCEL_MY_ACCOUNT_DELETION_REQUEST,
  MY_ACCOUNT_DELETION_REQUEST,
  REQUEST_ACCOUNT_DELETION_OTP,
  type PendingRequest,
} from './security-queries';
import { sealedBody, useCodeGoesToWhatsapp } from './useCodeGoesToWhatsapp';

interface Props {
  onToast: (message: string) => void;
}

/**
 * The deletion corner of Profile → Settings.
 *
 * Two states, never both: the member has an open request, or they can file
 * one. The banner replaces the button rather than sitting beside it, because
 * a "Request deletion" button under a "Deletion requested" notice reads as an
 * invitation to ask twice.
 */
export default function DeletionRequestPanel({ onToast }: Readonly<Props>) {
  const { t } = useTranslation();
  const { logout } = useUserData();
  const byWhatsapp = useCodeGoesToWhatsapp();
  const [step, setStep] = useState<'CONFIRM' | 'CODE' | null>(null);
  const timer = useOtpTimer();
  const [submitted, setSubmitted] = useState<PendingRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data, refetch } = useQuery<any>(MY_ACCOUNT_DELETION_REQUEST, {
    fetchPolicy: 'cache-and-network',
  });
  const { data: settingsData } = useQuery<any>(ACCOUNT_DELETION_SETTINGS);
  const [requestOtp, { loading: requesting }] = useMutation<any>(REQUEST_ACCOUNT_DELETION_OTP);
  const [cancelRequest, { loading: cancelling }] = useMutation<any>(CANCEL_MY_ACCOUNT_DELETION_REQUEST);

  const pending: PendingRequest | null = data?.myAccountDeletionRequest ?? null;
  const retentionDays: number | null = settingsData?.accountDeletionSettings?.retention_days ?? null;

  const startFlow = async () => {
    setError(null);
    try {
      const res = await requestOtp();
      timer.sent(res.data?.requestAccountDeletionOtp);
      setStep('CODE');
    } catch (e) {
      // "Too soon" means a code is already out, so its box opens.
      if (timer.refused(e)) setStep('CODE');
      else setError(parseApiError(e));
    }
  };

  const withdraw = async () => {
    setError(null);
    try {
      await cancelRequest();
      await refetch();
      onToast(t('mweb.account.deletion.withdrawn'));
    } catch (e) {
      setError(parseApiError(e));
    }
  };

  const onSubmitted = (request: PendingRequest) => {
    setStep(null);
    setSubmitted(request);
  };

  // The member has seen the date and the reference: end the hold the submit
  // took on the revoke frame, then sign out.
  const signOut = () => {
    releaseSessionRevoked(ACCOUNT_DELETION_REVOKE_REASON);
    logout();
  };

  if (pending) {
    return (
      <Stack spacing={1}>
        <Alert severity="warning" data-testid="deletion-pending">
          <AlertTitle>{t('mweb.account.deletion.pendingTitle')}</AlertTitle>
          <Typography variant="body2">{t('mweb.account.deletion.pendingBody')}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
            {t('mweb.account.deletion.deletesOn', {
              vars: { date: formatDate(pending.scheduled_delete_at) },
            })}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              color: "text.secondary",
              display: "block",
              mt: 0.5
            }}>
            {t('mweb.account.deletion.pendingRef', { vars: { code: pending.request_id } })} ·{' '}
            {t('mweb.account.deletion.pendingOn', {
              vars: { date: formatDate(pending.requested_at) },
            })}
          </Typography>
        </Alert>
        <DuncitButton
          color="inherit"
          onClick={() => {
            withdraw().catch(() => undefined);
          }}
          disabled={cancelling}
          data-testid="withdraw-deletion"
          sx={{ alignSelf: 'flex-start', bgcolor: 'action.hover', minHeight: 40 }}
        >
          {cancelling
            ? t('mweb.account.deletion.withdrawing')
            : t('mweb.account.deletion.withdraw')}
        </DuncitButton>
        {error && (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
      </Stack>
    );
  }

  return (
    <Stack spacing={1}>
      {/* The danger corner: one row in the danger colour, never a filled button. */}
      <DuncitButton
        color="error"
        fullWidth
        startIcon={
          <IconDisc tone="danger">
            <DeleteForeverIcon />
          </IconDisc>
        }
        endIcon={<ChevronRightIcon />}
        onClick={() => setStep('CONFIRM')}
        data-testid="open-delete-account"
        sx={{
          justifyContent: 'flex-start',
          px: 0.5,
          py: 0.75,
          fontSize: 15,
          fontWeight: 500,
          borderRadius: '16px',
          '& .MuiButton-startIcon': { mr: 2, ml: 0 },
          '& .MuiButton-endIcon': { ml: 'auto', color: 'text.secondary' },
        }}
      >
        {t('mweb.account.deletion.action')}
      </DuncitButton>
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <ConfirmDialog
        open={step === 'CONFIRM'}
        title={t('mweb.account.deletion.confirmTitle')}
        message={sealedBody(t, byWhatsapp, retentionDays)}
        confirmLabel={t('mweb.account.deletion.confirmCta')}
        destructive
        busy={requesting}
        onConfirm={() => {
          startFlow().catch(() => undefined);
        }}
        onClose={() => setStep(null)}
      />
      <DeleteAccountDialog
        open={step === 'CODE'}
        onClose={() => setStep(null)}
        timer={timer}
        byWhatsapp={byWhatsapp}
        onSubmitted={onSubmitted}
      />
      <DeletionSubmittedDialog
        open={!!submitted}
        code={submitted?.request_id ?? ''}
        deletesOn={submitted?.scheduled_delete_at ?? ''}
        onSignOut={signOut}
      />
    </Stack>
  );
}
