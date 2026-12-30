import { useEffect, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { isOtp } from '@duncit/regex';
import { Input, Text, XStack } from 'tamagui';

import { OtpExpiry } from '@/components/OtpExpiry';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import {
  requestEmailVerificationOtp,
  verifyEmailVerificationOtp,
} from '@/services/email-verification.service';
import { useTranslation } from '@/hooks/useTranslation';

import { AddEmailCard } from './AddEmailCard';
import { EmailOtpSendButton } from './EmailOtpSendButton';
import { OtpVerifiedDialog } from './OtpVerifiedDialog';

interface Props {
  email?: string | null;
  verified: boolean;
  /** Refresh the account so the verified badge updates immediately. */
  onVerified: () => void;
  /** Arriving from the Home nudge — mail the OTP straight away so the user
   * lands on a screen that is already waiting for the code. */
  autoSend?: boolean;
}

/**
 * Verify the account's email with a mailed OTP — the RN twin of mWeb's
 * EmailVerificationForm. "Send OTP" mails a code to the address already on the
 * account (neither mutation takes an email), then the code is entered here.
 *
 * The Home banner deep-links to this section, so it always renders on the
 * Profile screen while the email is unverified.
 */
export function EmailVerificationSection({
  email,
  verified,
  onVerified,
  autoSend = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [requested, setRequested] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [showVerified, setShowVerified] = useState(false);

  const sendOtp = async () => {
    setError(null);
    setMessage(null);
    setSending(true);
    try {
      const result = await requestEmailVerificationOtp();
      setRequested(true);
      timer.sent(result.answer);
      setDevOtp(result.devOtp);
      setMessage(`OTP sent to ${email}`);
    } catch (e) {
      timer.refused(e);
      setError(e instanceof Error ? e.message : t('mweb.account.couldNotSendTheOtp'));
    } finally {
      setSending(false);
    }
  };

  // Deep-linked from Home: mail the code once, so the user lands on a screen
  // already waiting for it. The ref keeps a re-render from sending twice.
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (!autoSend || verified || !email || autoSentRef.current) return;
    autoSentRef.current = true;
    fireAndForget(sendOtp());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sendOtp is stable in effect
  }, [autoSend, verified, email]);

  const verify = async () => {
    setError(null);
    setVerifying(true);
    try {
      await verifyEmailVerificationOtp(otp.trim());
      setMessage(t('mweb.common.emailVerified'));
      setOtp('');
      setShowVerified(true);
      onVerified();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('mweb.account.invalidOtp'));
    } finally {
      setVerifying(false);
    }
  };

  // Verified needs no row of its own. The tick beside the name in ProfileHeader
  // already says it, and repeating it as a sentence spent a full row of the
  // profile restating something the header had covered. The refetch flips
  // `verified` right after a good code, so the confirmation dialog sits
  // outside the card to outlive it.
  const verifiedDialog = (
    <OtpVerifiedDialog open={showVerified} email={email} onClose={() => setShowVerified(false)} />
  );
  if (verified) return verifiedDialog;
  if (!email) return <AddEmailCard onAdded={onVerified} />;

  const idleSendLabel = requested ? 'Resend OTP' : 'Send OTP';
  const sendLabel = sending ? 'Sending…' : timer.resendText(idleSendLabel);
  // Same rule the mWeb twin's Zod schema enforces, from the shared package —
  // so a short code is caught here instead of costing a server round-trip.
  const otpValid = isOtp(otp.trim());
  const otpHint = otp.length > 0 && !otpValid;

  // The badges card above ends flush with its own border, so the heading needs a
  // top margin of its own. It lives here rather than on the parent so a verified
  // account — which renders nothing — leaves no empty band behind.
  return (
    <>
      {verifiedDialog}
      <SurfaceCard testID="email-verification" gap={12}>
        <XStack alignItems="center" gap={8}>
          <MaterialIcons name="mark-email-read" size={18} color={accent} />
          <Text role="heading" fontSize={15} fontWeight="600" color="$color">
            Verify email
          </Text>
        </XStack>
        <Text fontSize={14} color="$muted">
          {email}
        </Text>

        {message ? (
          <Text testID="email-verification-message" role="status" fontSize={12} color="$accent">
            {message}
          </Text>
        ) : null}
        {devOtp ? (
          <Text testID="email-verification-dev-otp" fontSize={12} color="$muted">
            Dev OTP: {devOtp}
          </Text>
        ) : null}
        {error ? (
          <Text testID="email-verification-error" role="alert" fontSize={12} color="$danger">
            {error}
          </Text>
        ) : null}

        <XStack gap={8} alignItems="center">
          <Input
            testID="email-verification-otp"
            flex={1}
            size="$4"
            borderRadius={14}
            backgroundColor="$soft"
            color="$color"
            placeholderTextColor="$muted"
            borderColor={error || otpHint ? '$danger' : 'transparent'}
            value={otp}
            onChangeText={setOtp}
            placeholder={t('mweb.common.enterOtp')}
            keyboardType="number-pad"
            autoComplete="sms-otp"
            textContentType="oneTimeCode"
            maxLength={6}
            aria-label={t('mweb.account.emailVerificationOtp')}
          />
          <EmailOtpSendButton
            idleLabel={idleSendLabel}
            label={sendLabel}
            sending={sending}
            disabled={sending || timer.waiting}
            onPress={() => fireAndForget(sendOtp())}
          />
        </XStack>

        <OtpExpiry clock={timer.clock} />
        {otpHint ? (
          <Text testID="email-verification-hint" role="alert" fontSize={12} color="$danger">
            Enter the OTP we sent
          </Text>
        ) : null}

        <PrimaryButton
          testID="email-verification-submit"
          // PrimaryButton swaps the label for a Spinner while loading, so a
          // "Verifying…" branch here would never render.
          label={t('mweb.common.verify')}
          loading={verifying}
          disabled={verifying || !otpValid}
          onPress={verify}
        />
      </SurfaceCard>
    </>
  );
}
