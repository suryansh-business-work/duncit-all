import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Link, Stack } from '@mui/material';
import { useOtpTimer } from '@duncit/app-settings';
import { buildSignupStepperLabels } from '@duncit/utils';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import OtpCodeStep from '../../components/auth-ui/OtpCodeStep';
import SendingCode from '../../components/auth-ui/SendingCode';
import { useTranslation } from '../../i18n/useTranslation';
import { parseApiError } from '../../utils/parseApiError';
import { REQUEST_SIGNUP_OTP, VERIFY_SIGNUP_OTP } from './queries';

interface Props {
  /** The dial code and number the form settled. */
  extension: string;
  number: string;
  /** True while the proof is being spent on the account. */
  creating: boolean;
  /** The proof of the number, on its way to the door that creates the account. */
  onVerified: (whatsappToken: string) => void;
  /** Why the account the proof was spent on was refused — shown here, the only step left. */
  refusal?: string | null;
  /** Back to the form, to correct the number. */
  onEdit: () => void;
}

/**
 * The WhatsApp code that stands between a number and its account.
 *
 * Both mutations here are PUBLIC, because there is no account yet: this step is
 * what decides whether there will be one. Proving the code returns a one-shot
 * token, and the flow spends it on `register` straight away.
 */
export default function VerifyWhatsappStep({
  extension,
  number,
  creating,
  onVerified,
  refusal,
  onEdit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = buildSignupStepperLabels(t);
  const [requestOtp, { loading: sending }] = useMutation<any>(REQUEST_SIGNUP_OTP);
  const [verifyOtp, { loading: proving }] = useMutation<any>(VERIFY_SIGNUP_OTP);
  const [error, setError] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string | null>(null);
  /** True once a code is out and the boxes can be shown. */
  const [sent, setSent] = useState(false);
  const timer = useOtpTimer();
  /** The first send is automatic; this stops React's double-effect sending twice. */
  const asked = useRef(false);
  const destination = `${extension} ${number}`.trim();

  const send = async () => {
    setError(null);
    try {
      const res = await requestOtp({ variables: { ext: extension, num: number, email: null } });
      timer.sent(res.data?.requestSignupWhatsAppOtp);
      setTestCode(res.data?.requestSignupWhatsAppOtp?.dev_otp ?? null);
      setSent(true);
    } catch (e) {
      // "Too soon" means a code already went out and still works.
      if (timer.refused(e)) setSent(true);
      setError(parseApiError(e));
    }
  };

  /* The code goes out as the step opens: the person has just typed the number,
     so making them press "Send" first is a click that asks nothing. */
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    send().catch(() => undefined);
    // Deliberately once per mount — the number does not change while showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (otp: string) => {
    setError(null);
    try {
      const res = await verifyOtp({ variables: { ext: extension, num: number, otp } });
      const proof = res.data?.verifySignupWhatsAppOtp?.whatsapp_token;
      if (proof) onVerified(proof);
    } catch (e) {
      setError(parseApiError(e));
    }
  };

  const edit = (
    <Link component="button" type="button" onClick={onEdit} data-testid="signup-edit-number" variant="body2">
      {`${t('mweb.quickAuth.wrongNumber')} ${t('mweb.quickAuth.edit')}`}
    </Link>
  );

  if (!sent) {
    if (!error || sending) return <SendingCode body={t('mweb.quickAuth.sendingWhatsapp', { vars: { destination } })} />;
    return (
      <Stack spacing={2} sx={{ alignItems: 'center' }}>
        <Alert severity="error" data-testid="signup-verify-error" sx={{ width: '100%' }}>
          {error}
        </Alert>
        <AuthSubmit
          type="button"
          data-testid="signup-resend"
          onClick={() => {
            send().catch(() => undefined);
          }}
        >
          {labels.resend}
        </AuthSubmit>
        {edit}
      </Stack>
    );
  }

  return (
    <OtpCodeStep
      title={t('mweb.quickAuth.whatsappCodeSent')}
      body={t('mweb.quickAuth.codeSignupBody', { vars: { destination } })}
      testCode={testCode}
      // The step's own code errors first; otherwise the refusal of the account itself.
      error={error ?? refusal}
      verifying={proving || creating}
      resending={sending}
      timer={timer}
      onComplete={(otp) => {
        verify(otp).catch(() => undefined);
      }}
      onResend={() => {
        send().catch(() => undefined);
      }}
    >
      {edit}
    </OtpCodeStep>
  );
}
