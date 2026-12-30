import { useMemo, useState, type ComponentProps } from 'react';
import { useForm } from 'react-hook-form';
import {
  blankDocumentNumberValues,
  blankOtpValues,
  DOCUMENT_NUMBER_CONFIG,
  isVerificationLocked,
  makeDocumentNumberSchema,
  makeOtpSchema,
  submissionErrorMessage,
  type DocumentNumberValues,
  type OtpValues,
} from '@duncit/verification';
import type { OtpAnswer } from '@duncit/utils';
import { Text, XStack } from 'tamagui';

import { OtpExpiry } from '@/components/OtpExpiry';
import type { Verification } from '@/hooks/useVerifications';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '../../utils/form-resolver';

import { AadhaarNumberStep, AadhaarOtpStep } from './AadhaarOtpSteps';
import { DocumentNumberCard } from './DocumentNumberCard';
import { KycPill } from './KycPill';
import { VerificationCard } from './VerificationCard';

type CardProps = ComponentProps<typeof DocumentNumberCard>;

interface Props {
  item: Verification;
  busy: boolean;
  onPickImage: CardProps['onPickImage'];
  onPickPdf: CardProps['onPickPdf'];
  /** The card upload, for "Upload Aadhaar card instead". */
  onSubmitCard: (value: string, doc: Parameters<CardProps['onSubmit']>[1]) => Promise<void>;
  /** Throw with the reason when the vendor refuses; answers how long its code works. */
  onRequestOtp: (value: string) => Promise<OtpAnswer>;
  onVerifyOtp: (otp: string) => Promise<void>;
}

const AADHAAR = DOCUMENT_NUMBER_CONFIG.AADHAAR;

/**
 * Aadhaar by OTP — the RN twin of mWeb's AadhaarOtpCard, offered when the
 * active vendor has the flow (myVerificationOptions.aadhaar_otp). The manual card
 * upload stays one tap away.
 */
export function AadhaarOtpCard({
  item,
  busy,
  onPickImage,
  onPickPdf,
  onSubmitCard,
  onRequestOtp,
  onVerifyOtp,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [useCard, setUseCard] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [error, setError] = useState<string | null>(null);
  const numberSchema = useMemo(() => makeDocumentNumberSchema(AADHAAR, t), [t]);
  const otpSchema = useMemo(() => makeOtpSchema(t), [t]);
  const numberForm = useForm<DocumentNumberValues, any, DocumentNumberValues>({
    resolver: formResolver<DocumentNumberValues>(numberSchema),
    defaultValues: blankDocumentNumberValues,
  });
  const otpForm = useForm<OtpValues, any, OtpValues>({
    resolver: formResolver<OtpValues>(otpSchema),
    defaultValues: blankOtpValues,
  });

  const switchPill = (toCard: boolean) => (
    <XStack>
      <KycPill
        testID={toCard ? 'verification-aadhaar-use-card' : 'verification-aadhaar-use-otp'}
        label={t(toCard ? 'verification.useCardInstead' : 'verification.useOtpInstead')}
        disabled={busy}
        onPress={() => {
          setError(null);
          setUseCard(toCard);
        }}
      />
    </XStack>
  );

  if (useCard) {
    return (
      <DocumentNumberCard
        item={item}
        kind="AADHAAR"
        busy={busy}
        footer={switchPill(false)}
        onPickImage={onPickImage}
        onPickPdf={onPickPdf}
        onSubmit={onSubmitCard}
      />
    );
  }

  const onFile = AADHAAR.onFile(item);
  const onFileLine = onFile ? (
    <Text testID="verification-aadhaar-on-file" fontSize={14} color="$color">
      {t(AADHAAR.onFileKey)}: {onFile}
    </Text>
  ) : null;
  if (isVerificationLocked(item.status))
    return <VerificationCard item={item}>{onFileLine}</VerificationCard>;

  const attempt = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(submissionErrorMessage(e, t('verification.otpFailed')));
    }
  };

  const send = numberForm.handleSubmit((values) =>
    attempt(async () => {
      const digits = AADHAAR.toInput(values.value);
      timer.sent(await onRequestOtp(digits));
      otpForm.reset(blankOtpValues);
      setSentTo(`XXXX XXXX ${digits.slice(-4)}`);
    }),
  );

  const verify = otpForm.handleSubmit((values) =>
    attempt(async () => {
      await onVerifyOtp(values.otp);
      setSentTo(null);
    }),
  );

  return (
    <VerificationCard item={item}>
      {onFileLine}
      {sentTo === null ? (
        <AadhaarNumberStep
          control={numberForm.control}
          busy={busy}
          onSubmit={send}
          footer={switchPill(true)}
        />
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
      {error ? (
        <Text role="alert" testID="verification-aadhaar-otp-error" fontSize={12} color="$danger">
          {error}
        </Text>
      ) : null}
    </VerificationCard>
  );
}
