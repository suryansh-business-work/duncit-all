import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Link, Stack } from '@mui/material';
import { buildOtpLoginLabels, recoveryDestination, type RecoveryHandoff } from '@duncit/utils';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import OtpCodeStep from '../../components/auth-ui/OtpCodeStep';
import SendingCode from '../../components/auth-ui/SendingCode';
import { useTranslation } from '../../i18n/useTranslation';
import { useWithRedirect } from '../../utils/redirect';
import { useOtpLogin } from './useOtpLogin';

interface Props {
  contact: RecoveryHandoff;
  onAuthed: (token: string, user: { onboarding_survey_completed?: boolean | null } | null) => Promise<void>;
  onUsePassword: () => void;
  onChangeContact: () => void;
}

/**
 * Signing in with a code. It is sent as the step opens — the person has just
 * said where to — and a correct one signs them in as soon as it is typed.
 */
export default function LoginOtpStep({ contact, onAuthed, onUsePassword, onChangeContact }: Readonly<Props>) {
  const { t } = useTranslation();
  const authLink = useWithRedirect();
  const navigate = useNavigate();
  const otp = useOtpLogin(onAuthed, contact);
  const labels = buildOtpLoginLabels(t);
  const { state, error, notFound, notSent, testCode, timer, busy } = otp;
  const isPhone = contact.channel === 'PHONE';
  const destination = recoveryDestination(contact.channel, contact.draft);

  /** The first send is automatic; this stops React's double-effect sending twice. */
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    otp.sendCode(contact.draft).catch(() => undefined);
    // Once per mount: the step is remounted for another address or number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resend = () => {
    otp.sendCode(contact.draft).catch(() => undefined);
  };

  let failure: string | null = error;
  if (notFound) failure = labels.notFound;
  else if (notSent) failure = labels.notSent;

  const ways: ReactNode = (
    <Stack spacing={1} sx={{ alignItems: 'center' }}>
      <Link component="button" type="button" onClick={onUsePassword} data-testid="otp-use-password" variant="body2">
        {t('mweb.quickAuth.usePasswordInstead')}
      </Link>
      <Link component="button" type="button" onClick={onChangeContact} data-testid="otp-change" variant="body2">
        {isPhone ? t('mweb.quickAuth.changeNumber') : t('mweb.quickAuth.change')}
      </Link>
    </Stack>
  );

  if (state.step === 'CODE') {
    return (
      <OtpCodeStep
        title={isPhone ? t('mweb.quickAuth.whatsappCodeSent') : t('mweb.quickAuth.emailCodeTitle')}
        body={t('mweb.quickAuth.codeLoginBody', { vars: { destination } })}
        testCode={testCode}
        error={failure}
        verifying={busy.verifying}
        resending={busy.requesting}
        timer={timer}
        onComplete={(code) => {
          otp.submitCode(code).catch(() => undefined);
        }}
        onResend={resend}
      >
        {ways}
      </OtpCodeStep>
    );
  }

  if (!failure || busy.requesting) {
    const bodyKey = isPhone ? 'mweb.quickAuth.sendingWhatsapp' : 'mweb.quickAuth.sendingEmail';
    return <SendingCode body={t(bodyKey, { vars: { destination } })} />;
  }

  return (
    <Stack spacing={2}>
      <Alert severity="error" data-testid="otp-login-error">
        {failure}
      </Alert>
      {notFound ? (
        <AuthSubmit type="button" onClick={() => navigate(authLink('/register'))} data-testid="otp-create-account">
          {t('mweb.quickAuth.createAccount')}
        </AuthSubmit>
      ) : (
        <AuthSubmit type="button" onClick={resend} data-testid="otp-retry">
          {labels.sendCode}
        </AuthSubmit>
      )}
      {ways}
    </Stack>
  );
}
