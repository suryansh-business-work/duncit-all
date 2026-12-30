import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  blankOtpValues,
  CONTACT_NUMBER_COPY,
  isVerificationSettled,
  makeOtpSchema,
  submissionErrorMessage,
  type ContactField,
  type OtpValues,
} from '@duncit/verification';
import type { OtpAnswer } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { OtpExpiry } from '@/components/OtpExpiry';
import type { Verification } from '@/hooks/useVerifications';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '../../utils/form-resolver';

import { AadhaarOtpStep } from './AadhaarOtpSteps';
import { KycPill } from './KycPill';
import { VerificationCard } from './VerificationCard';

interface Props {
  item: Verification;
  field: ContactField;
  busy: boolean;
  /** Throw with the reason when the code could not be sent; answers the server's own answer. */
  onRequest: (field: ContactField) => Promise<OtpAnswer & { test_code?: string | null }>;
  onConfirm: (field: ContactField, otp: string) => Promise<void>;
}

/**
 * PHONE / WHATSAPP — the RN twin of mWeb's ContactNumberCard: a code to the
 * number already on the account, by SMS for the phone and on WhatsApp for the
 * WhatsApp number. The number itself is changed in the profile, not here.
 */
export function ContactNumberCard({ item, field, busy, onRequest, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = CONTACT_NUMBER_COPY[field];
  const prefix = `verification-${field.toLowerCase()}`;
  const [sent, setSent] = useState<{ testCode: string | null } | null>(null);
  const timer = useOtpTimer();
  const [error, setError] = useState<string | null>(null);
  const otpSchema = useMemo(() => makeOtpSchema(t), [t]);
  const otpForm = useForm<OtpValues, any, OtpValues>({
    resolver: formResolver<OtpValues>(otpSchema),
    defaultValues: blankOtpValues,
  });

  const onFile = item.contact_number ? (
    <Text testID={`${prefix}-on-file`} fontSize={14} color="$color">
      {t('verification.numberOnFile')}: {item.contact_number}
    </Text>
  ) : null;

  if (isVerificationSettled(item.status))
    return <VerificationCard item={item}>{onFile}</VerificationCard>;
  if (!item.contact_number) {
    return (
      <VerificationCard item={item}>
        <Text testID={`${prefix}-missing`} fontSize={12} color="$muted">
          {t(copy.missingKey)}
        </Text>
      </VerificationCard>
    );
  }

  const attempt = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
    } catch (e) {
      // "Too soon" means a code is already out, so its box opens.
      if (timer.refused(e)) setSent((prev) => prev ?? { testCode: null });
      setError(submissionErrorMessage(e, t('verification.numberFailed')));
    }
  };

  const send = () =>
    attempt(async () => {
      const answer = await onRequest(field);
      timer.sent(answer);
      otpForm.reset(blankOtpValues);
      setSent({ testCode: answer.test_code ?? null });
    });

  const verify = otpForm.handleSubmit((values) =>
    attempt(async () => {
      await onConfirm(field, values.otp);
      setSent(null);
    }),
  );

  const note = (
    <>
      {sent?.testCode ? (
        <Text testID={`${prefix}-test-code`} fontSize={12} color="$muted">
          {t('verification.testCode', { vars: { code: sent.testCode } })}
        </Text>
      ) : null}
      <OtpExpiry clock={timer.clock} />
    </>
  );

  return (
    <VerificationCard item={item}>
      {onFile}
      {sent === null ? (
        <YStack gap={12}>
          <Text fontSize={12} color="$muted">
            {t(copy.noteKey)}
          </Text>
          <XStack>
            <KycPill
              testID={`${prefix}-send-code`}
              label={
                busy ? t('verification.sendingOtp') : timer.resendText(t('verification.sendCode'))
              }
              busy={busy}
              disabled={timer.waiting}
              onPress={send}
            />
          </XStack>
        </YStack>
      ) : (
        <AadhaarOtpStep
          control={otpForm.control}
          busy={busy}
          sentTo={item.contact_number}
          onSubmit={verify}
          onChangeNumber={() => setSent(null)}
          testIdPrefix={prefix}
          sentKey={copy.sentKey}
          backKey="verification.sendNewCode"
          note={note}
        />
      )}
      {error ? (
        <Text role="alert" testID={`${prefix}-error`} fontSize={12} color="$danger">
          {error}
        </Text>
      ) : null}
    </VerificationCard>
  );
}
