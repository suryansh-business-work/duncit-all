import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import {
  ACCOUNT_DELETION_REVOKE_REASON,
  holdSessionRevoked,
  releaseSessionRevoked,
} from '@duncit/user-core';
import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  Link,
  Stack,
  Typography,
} from '@mui/material';
import { DeleteAccountForm, type DeleteAccountValues } from '../../forms/delete-account';
import { OtpExpiry, type OtpTimerView } from '@duncit/app-settings';
import { parseApiError } from '../../utils/parseApiError';
import {
  REQUEST_ACCOUNT_DELETION_OTP,
  SUBMIT_ACCOUNT_DELETION_REQUEST,
  type PendingRequest,
} from './security-queries';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Started by the parent, which sent the first code. */
  timer: OtpTimerView;
  /** The account has no address: the code went to WhatsApp. */
  byWhatsapp?: boolean;
  /** Hands the filed request up: the parent tells the member the date on it,
   * then signs them out. */
  onSubmitted: (request: PendingRequest) => void;
}

/**
 * The code step of the deletion flow — the warning lives in the parent
 * ConfirmDialog, which sends the code before opening this.
 *
 * Submitting FILES a request; it does not delete. The copy says so, because a
 * dialog that still said "permanently delete" would be describing something
 * that no longer happens here.
 */
export default function DeleteAccountDialog({
  open,
  onClose,
  timer,
  byWhatsapp = false,
  onSubmitted,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const sentNote = byWhatsapp ? 'mweb.account.deletion.otpSentWhatsapp' : 'mweb.account.deletion.otpSent';
  // What a resend answered; until then the note says where the first code went.
  const [answer, setAnswer] = useState<string | null>(null);
  const info = answer ?? t(sentNote);
  const [requestOtp, { loading: requesting }] = useMutation<any>(REQUEST_ACCOUNT_DELETION_OTP);
  const [submitRequest, { loading: submitting }] = useMutation<any>(SUBMIT_ACCOUNT_DELETION_REQUEST);

  const handleResend = () => {
    requestOtp()
      .then((res) => {
        timer.sent(res.data?.requestAccountDeletionOtp);
        setAnswer(t(sentNote));
      })
      .catch((e) => {
        timer.refused(e);
        setAnswer(parseApiError(e));
      });
  };

  const handleSubmit = async (values: DeleteAccountValues) => {
    // Filing ends every session, and the socket can say so before this answer
    // lands — so this tab holds that frame off until the member signs out from
    // the "request received" dialog. Other tabs and devices sign out at once.
    holdSessionRevoked(ACCOUNT_DELETION_REVOKE_REASON);
    try {
      const { data } = await submitRequest({
        variables: { input: { otp: values.otp, reason: values.reason, surface: 'MWEB' } },
      });
      onSubmitted(data.submitAccountDeletionRequest);
    } catch (e) {
      releaseSessionRevoked(ACCOUNT_DELETION_REVOKE_REASON);
      throw new Error(parseApiError(e));
    }
  };

  return (
    <Dialog data-testid="delete-account-dialog" open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle data-testid="delete-account-dialog-title">{t('mweb.account.deletion.action')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Alert data-testid="delete-account-info" severity="info">{info}</Alert>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t('mweb.account.deletion.otpIntro')}
          </Typography>
          <DeleteAccountForm loading={submitting} byWhatsapp={byWhatsapp} onSubmit={handleSubmit} />
          <OtpExpiry clock={timer.clock} />
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
              textAlign: "center"
            }}>
            {t('mweb.account.deletion.didntGetIt')}{' '}
            <Link
              data-testid="delete-account-resend"
              component="button"
              type="button"
              onClick={handleResend}
              disabled={requesting || timer.waiting}
              underline="hover"
            >
              {requesting
                ? t('mweb.account.deletion.resending')
                : timer.resendText(t('mweb.account.deletion.resend'))}
            </Link>
          </Typography>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
