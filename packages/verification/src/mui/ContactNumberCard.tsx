import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { OtpExpiry, useOtpTimer, type OtpAnswer } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

import { submissionErrorMessage } from '../error-message';
import { blankOtpValues, makeOtpSchema } from '../kyc.form';
import { CONTACT_NUMBER_COPY, isVerificationSettled } from '../labels';
import type { ContactField, OtpValues, Verification } from '../types';
import { AadhaarOtpStep } from './AadhaarOtpSteps';
import { useTranslation } from './i18n';
import { CONFIRM_NUMBER_VERIFICATION_OTP, REQUEST_NUMBER_VERIFICATION_OTP } from './queries';
import VerificationCardShell from './VerificationCardShell';

interface Props {
  item: Verification & { type: ContactField };
  onChanged: () => void;
  onError: (msg: string) => void;
}

const CAPTION = { color: 'text.secondary', display: 'block', mt: 0.5 } as const;

/**
 * PHONE / WHATSAPP: the number already on the account, proved by a code sent to
 * it — by SMS for the phone, on WhatsApp for the WhatsApp number. The number is
 * changed in the profile, not here, so the card only ever sends to what is on file.
 */
export default function ContactNumberCard({ item, onChanged, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = CONTACT_NUMBER_COPY[item.type];
  const prefix = `verification-${item.type.toLowerCase()}`;
  const [sent, setSent] = useState<{ testCode: string | null } | null>(null);
  const timer = useOtpTimer();
  const [busy, setBusy] = useState(false);
  const otpSchema = useMemo(() => makeOtpSchema(t), [t]);
  const otpForm = useForm<OtpValues>({ resolver: zodResolver(otpSchema), defaultValues: blankOtpValues });
  const [requestCode] = useMutation<{ requestMyNumberVerificationOtp: OtpAnswer & { test_code: string | null } }>(REQUEST_NUMBER_VERIFICATION_OTP);
  const [confirmCode] = useMutation(CONFIRM_NUMBER_VERIFICATION_OTP);

  const onFile = item.contact_number ? (
    <Typography variant="body2" data-testid={`${prefix}-on-file`} sx={{ mt: 0.75 }}>
      {t('verification.numberOnFile')}: {item.contact_number}
    </Typography>
  ) : null;

  if (isVerificationSettled(item.status)) return <VerificationCardShell item={item}>{onFile}</VerificationCardShell>;
  if (!item.contact_number) {
    return (
      <VerificationCardShell item={item}>
        <Typography variant="caption" data-testid={`${prefix}-missing`} sx={CAPTION}>
          {t(copy.missingKey)}
        </Typography>
      </VerificationCardShell>
    );
  }

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      // "Too soon" means a code is already out, so its box opens.
      if (timer.refused(e)) setSent((prev) => prev ?? { testCode: null });
      onError(submissionErrorMessage(e, t('verification.numberFailed')));
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      const result = await requestCode({ variables: { field: item.type } });
      const answer = result.data?.requestMyNumberVerificationOtp;
      timer.sent(answer);
      otpForm.reset(blankOtpValues);
      setSent({ testCode: answer?.test_code ?? null });
    });

  const verify = otpForm.handleSubmit((values) =>
    run(async () => {
      await confirmCode({ variables: { field: item.type, otp: values.otp.trim() } });
      setSent(null);
      onChanged();
    }),
  );

  const note = (
    <>
      {sent?.testCode && (
        <Typography variant="caption" data-testid={`${prefix}-test-code`} sx={CAPTION}>
          {t('verification.testCode', { vars: { code: sent.testCode } })}
        </Typography>
      )}
      <OtpExpiry clock={timer.clock} />
    </>
  );

  return (
    <VerificationCardShell item={item}>
      {onFile}
      {sent === null ? (
        <Stack spacing={1.25} sx={{ mt: 1.5 }}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(copy.noteKey)}
          </Typography>
          <DuncitButton variant="contained" disabled={busy || timer.waiting} onClick={send} data-testid={`${prefix}-send-code`} sx={{ borderRadius: 999, fontWeight: 700, alignSelf: 'flex-start' }}>
            {busy ? t('verification.sendingOtp') : timer.resendText(t('verification.sendCode'))}
          </DuncitButton>
        </Stack>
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
    </VerificationCardShell>
  );
}
