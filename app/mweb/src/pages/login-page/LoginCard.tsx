import type { ReactNode } from 'react';
import { Stack } from '@mui/material';
import type { RecoveryHandoff } from '@duncit/utils';
import AuthHeading from '../../components/AuthHeading';
import AuthScreenFrame from '../../components/AuthScreenFrame';
import { useTranslation } from '../../i18n/useTranslation';

/** Which part of the sign-in screen is showing. */
export type LoginStep = 'CHOOSE' | 'PASSWORD' | 'OTP';

interface Props {
  step: LoginStep;
  /** Set on the steps after the first. */
  contact: RecoveryHandoff | null;
  children: ReactNode;
}

/** The sign-in screen's frame and heading; the step itself is its child. */
export default function LoginCard({ step, contact, children }: Readonly<Props>) {
  const { t } = useTranslation();
  // Decided above the JSX (S3358): the code step names where to look.
  let title = t('mweb.quickAuth.welcomeTitle');
  if (step === 'OTP') {
    title =
      contact?.channel === 'PHONE'
        ? t('mweb.quickAuth.whatsappCodeTitle')
        : t('mweb.quickAuth.emailCodeTitle');
  }

  return (
    <AuthScreenFrame center>
      <Stack data-testid="login-screen" spacing={3}>
        <AuthHeading
          title={title}
          subtitle={step === 'CHOOSE' ? t('mweb.quickAuth.welcomeSubtitle') : undefined}
        />
        {children}
      </Stack>
    </AuthScreenFrame>
  );
}
