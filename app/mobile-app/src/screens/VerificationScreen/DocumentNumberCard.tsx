import { useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import {
  blankDocumentNumberValues,
  DOCUMENT_NUMBER_CONFIG,
  documentNumberCopy,
  isDocumentTooLarge,
  isVerificationLocked,
  makeDocumentNumberSchema,
  submissionErrorMessage,
  type DocumentNumberValues,
} from '@duncit/verification';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { FormTextField } from '@/components/FormTextField';
import type { PickedDoc } from '@/hooks/verificationDocs';
import type { Verification } from '@/hooks/useVerifications';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '../../utils/form-resolver';

import { KycPill } from './KycPill';
import { VerificationCard } from './VerificationCard';

interface Props {
  item: Verification;
  kind: 'AADHAAR' | 'PAN';
  busy: boolean;
  /** A vendor checks the PAN (myVerificationOptions.pan_auto_check): the card is optional. */
  autoCheck?: boolean;
  /** Shown under the submit button: the Aadhaar card offers "Verify with OTP instead" here. */
  footer?: ReactNode;
  onPickImage: () => Promise<PickedDoc | null>;
  onPickPdf: () => Promise<PickedDoc | null>;
  /** Uploads the card (if chosen) and sends the number; throws with the reason when it fails. */
  onSubmit: (value: string, doc: PickedDoc | null) => Promise<void>;
}

/**
 * Aadhaar or PAN — the number and a photo/PDF of the card go to review together,
 * with the rules mWeb's card uses (@duncit/verification). The card is chosen
 * first and uploaded only on submit, so a typo never leaves an orphan upload.
 * With a vendor checking the PAN the card is optional and the answer comes back
 * at once.
 */
export function DocumentNumberCard({
  item,
  kind,
  busy,
  autoCheck = false,
  footer,
  onPickImage,
  onPickPdf,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const config = DOCUMENT_NUMBER_CONFIG[kind];
  const copy = documentNumberCopy(kind, autoCheck);
  const schema = useMemo(() => makeDocumentNumberSchema(config, t), [config, t]);
  const { control, handleSubmit } = useForm<DocumentNumberValues, any, DocumentNumberValues>({
    resolver: formResolver<DocumentNumberValues>(schema),
    defaultValues: blankDocumentNumberValues,
  });
  const [doc, setDoc] = useState<PickedDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = `verification-${kind.toLowerCase()}`;
  const onFile = config.onFile(item);

  const choose = (pick: () => Promise<PickedDoc | null>) => {
    setError(null);
    pick()
      .then((chosen) => {
        if (!chosen) return;
        if (isDocumentTooLarge(chosen)) setError(t('verification.tooLarge'));
        else setDoc(chosen);
      })
      .catch((e: unknown) => setError(submissionErrorMessage(e, t('verification.docFailed'))));
  };

  const submit = handleSubmit(async (values) => {
    if (!doc && copy.cardRequired) {
      setError(t('verification.cardRequired'));
      return;
    }
    setError(null);
    try {
      await onSubmit(values.value, doc);
    } catch (e) {
      setError(submissionErrorMessage(e, t('verification.kycFailed')));
    }
  });

  const onFileLine = onFile ? (
    <Text testID={`${id}-on-file`} fontSize={14} color="$color">
      {t(config.onFileKey)}: {onFile}
    </Text>
  ) : null;

  if (isVerificationLocked(item.status))
    return <VerificationCard item={item}>{onFileLine}</VerificationCard>;

  return (
    <VerificationCard item={item}>
      {onFileLine}
      <YStack gap={12}>
        <Text fontSize={12} color="$muted">
          {t(copy.noteKey)}
        </Text>
        <FormTextField
          control={control}
          name="value"
          label={t(config.labelKey)}
          placeholder={t(config.placeholderKey)}
          keyboardType={kind === 'AADHAAR' ? 'number-pad' : 'default'}
          autoCapitalize={kind === 'PAN' ? 'characters' : 'none'}
          required
        />
        <XStack gap={spacing.sm} flexWrap="wrap">
          <KycPill
            testID={`${id}-photo`}
            label={t('verification.uploadPhoto')}
            icon="image"
            disabled={busy}
            onPress={() => choose(onPickImage)}
          />
          <KycPill
            testID={`${id}-pdf`}
            label={t('verification.uploadPdf')}
            icon="picture-as-pdf"
            disabled={busy}
            onPress={() => choose(onPickPdf)}
          />
        </XStack>
        <Text testID={`${id}-file-name`} fontSize={12} color="$muted">
          {doc ? `${t('verification.cardChosen')}: ${doc.fileName}` : t('verification.chooseCard')}
        </Text>
        {error ? (
          <Text role="alert" testID={`${id}-error`} fontSize={12} color="$danger">
            {error}
          </Text>
        ) : null}
        <XStack>
          <KycPill
            testID={`${id}-submit`}
            label={busy ? t('verification.submitting') : t(copy.submitKey)}
            busy={busy}
            onPress={submit}
          />
        </XStack>
        {footer}
      </YStack>
    </VerificationCard>
  );
}
