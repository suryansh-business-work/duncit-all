import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Typography } from '@mui/material';
import { OtpExpiry, useOtpTimer, type OtpAnswer } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

import { submissionErrorMessage } from '../error-message';
import { blankDocumentNumberValues, blankOtpValues, DOCUMENT_NUMBER_CONFIG, makeDocumentNumberSchema, makeOtpSchema } from '../kyc.form';
import { isVerificationLocked } from '../labels';
import type { DocumentNumberValues, OtpValues, Verification } from '../types';
import { AadhaarNumberStep, AadhaarOtpStep } from './AadhaarOtpSteps';
import DocumentNumberCard from './DocumentNumberCard';
import { useTranslation } from './i18n';
import { REQUEST_AADHAAR_OTP, VERIFY_AADHAAR_OTP } from './queries';
import VerificationCardShell from './VerificationCardShell';

interface Props {
  item: Verification;
  onChanged: () => void;
  onError: (msg: string) => void;
}

const AADHAAR = DOCUMENT_NUMBER_CONFIG.AADHAAR;

/**
 * Aadhaar by OTP, offered when the active vendor has the flow
 * (myVerificationOptions.aadhaar_otp): the number, an OTP to the Aadhaar-linked
 * phone, and the answer at once. "Upload Aadhaar card instead" keeps the manual
 * review one tap away — for a phone the person no longer has, or a vendor that
 * is down.
 */
export default function AadhaarOtpCard({ item, onChanged, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const [useCard, setUseCard] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [busy, setBusy] = useState(false);
  const numberSchema = useMemo(() => makeDocumentNumberSchema(AADHAAR, t), [t]);
  const otpSchema = useMemo(() => makeOtpSchema(t), [t]);
  const numberForm = useForm<DocumentNumberValues>({ resolver: zodResolver(numberSchema), defaultValues: blankDocumentNumberValues });
  const otpForm = useForm<OtpValues>({ resolver: zodResolver(otpSchema), defaultValues: blankOtpValues });
  const [requestOtp] = useMutation<{ requestAadhaarOtp: OtpAnswer }>(REQUEST_AADHAAR_OTP);
  const [verifyOtp] = useMutation(VERIFY_AADHAAR_OTP);

  const switchButton = (toCard: boolean) => (
    <DuncitButton
      variant="text"
      size="small"
      onClick={() => setUseCard(toCard)}
      data-testid={toCard ? 'verification-aadhaar-use-card' : 'verification-aadhaar-use-otp'}
      sx={{ alignSelf: 'flex-start', fontWeight: 700 }}
    >
      {t(toCard ? 'verification.useCardInstead' : 'verification.useOtpInstead')}
    </DuncitButton>
  );

  if (useCard) {
    return <DocumentNumberCard item={item} kind="AADHAAR" onChanged={onChanged} onError={onError} footer={switchButton(false)} />;
  }

  const onFile = AADHAAR.onFile(item);
  const onFileLine = onFile ? (
    <Typography variant="body2" data-testid="verification-aadhaar-on-file" sx={{ mt: 0.75 }}>
      {t(AADHAAR.onFileKey)}: {onFile}
    </Typography>
  ) : null;
  if (isVerificationLocked(item.status)) return <VerificationCardShell item={item}>{onFileLine}</VerificationCardShell>;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      onError(submissionErrorMessage(e, t('verification.otpFailed')));
    } finally {
      setBusy(false);
    }
  };

  const send = numberForm.handleSubmit((values) =>
    run(async () => {
      const digits = AADHAAR.toInput(values.value);
      const result = await requestOtp({ variables: { aadhaar_number: digits } });
      timer.sent(result.data?.requestAadhaarOtp);
      otpForm.reset(blankOtpValues);
      setSentTo(`XXXX XXXX ${digits.slice(-4)}`);
    }),
  );

  const verify = otpForm.handleSubmit((values) =>
    run(async () => {
      await verifyOtp({ variables: { otp: values.otp.trim() } });
      setSentTo(null);
      onChanged();
    }),
  );

  return (
    <VerificationCardShell item={item}>
      {onFileLine}
      {sentTo === null ? (
        <AadhaarNumberStep control={numberForm.control} busy={busy} onSubmit={send} footer={switchButton(true)} />
      ) : (
        <AadhaarOtpStep
          control={otpForm.control}
          busy={busy}
          sentTo={sentTo}
          onSubmit={verify}
          onChangeNumber={() => setSentTo(null)}
          note={<OtpExpiry clock={timer.clock} />}
        />
      )}
    </VerificationCardShell>
  );
}
