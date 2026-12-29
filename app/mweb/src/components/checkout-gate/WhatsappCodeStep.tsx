import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Link } from '@mui/material';
import { useOtpTimer, type OtpAnswer } from '@duncit/app-settings';
import { CONFIRM_NUMBER_VERIFICATION_OTP, REQUEST_NUMBER_VERIFICATION_OTP } from '@duncit/verification/mui';
import OtpCodeStep from '../auth-ui/OtpCodeStep';
import SendingCode from '../auth-ui/SendingCode';
import { useTranslation } from '../../i18n/useTranslation';
import { parseApiError } from '../../utils/parseApiError';

interface Props {
  destination: string;
  onVerified: () => void;
  onChangeNumber: () => void;
}

type Requested = { requestMyNumberVerificationOtp: OtpAnswer & { test_code: string | null } };

/** A code to the WhatsApp number already on the account, sent as this opens. */
export default function WhatsappCodeStep({ destination, onVerified, onChangeNumber }: Readonly<Props>) {
  const { t } = useTranslation();
  const [requestCode, { loading: sending }] = useMutation<Requested>(REQUEST_NUMBER_VERIFICATION_OTP);
  const [confirmCode, { loading: verifying }] = useMutation(CONFIRM_NUMBER_VERIFICATION_OTP);
  const [sent, setSent] = useState(false);
  const [testCode, setTestCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useOtpTimer();
  /** The first send is automatic; this stops React's double-effect sending twice. */
  const asked = useRef(false);

  const send = async () => {
    setError(null);
    try {
      const res = await requestCode({ variables: { field: 'WHATSAPP' } });
      const answer = res.data?.requestMyNumberVerificationOtp;
      timer.sent(answer);
      setTestCode(answer?.test_code ?? null);
      setSent(true);
    } catch (e) {
      // "Too soon" means a code already went out and still works.
      if (timer.refused(e)) setSent(true);
      setError(parseApiError(e));
    }
  };
  const resend = () => {
    send().catch(() => undefined);
  };

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    resend();
    // Once per mount: the number does not change while this shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (otp: string) => {
    setError(null);
    try {
      await confirmCode({ variables: { field: 'WHATSAPP', otp } });
      onVerified();
    } catch (e) {
      setError(parseApiError(e));
    }
  };

  if (!sent && !error) {
    return <SendingCode body={t('mweb.quickAuth.sendingWhatsapp', { vars: { destination } })} />;
  }

  return (
    <OtpCodeStep
      title={t('mweb.quickAuth.whatsappCodeTitle')}
      body={t('mweb.quickAuth.codeSignupBody', { vars: { destination } })}
      testCode={testCode}
      error={error}
      verifying={verifying}
      resending={sending}
      timer={timer}
      onComplete={(code) => {
        verify(code).catch(() => undefined);
      }}
      onResend={resend}
    >
      <Link component="button" type="button" onClick={onChangeNumber} data-testid="pod-change-whatsapp" variant="body2">
        {t('mweb.quickAuth.changeNumber')}
      </Link>
    </OtpCodeStep>
  );
}
