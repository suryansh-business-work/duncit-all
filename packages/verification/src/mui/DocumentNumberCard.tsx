import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField, Typography } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { DuncitButton } from '@duncit/buttons';
import { useImagekitBase64Upload } from '@duncit/media-picker';

import { DOCUMENT_ACCEPT, isDocumentTooLarge } from '../documents';
import { submissionErrorMessage } from '../error-message';
import { blankDocumentNumberValues, DOCUMENT_NUMBER_CONFIG, documentNumberCopy, makeDocumentNumberSchema } from '../kyc.form';
import { isVerificationLocked } from '../labels';
import type { DocumentNumberValues, Verification } from '../types';
import { useTranslation } from './i18n';
import { SUBMIT_AADHAAR_VERIFICATION, SUBMIT_PAN_VERIFICATION } from './queries';
import VerificationCardShell from './VerificationCardShell';

interface Props {
  item: Verification;
  kind: 'AADHAAR' | 'PAN';
  /** A vendor checks the PAN (myVerificationOptions.pan_auto_check): the card is optional. */
  autoCheck?: boolean;
  /** Shown under the submit button: the Aadhaar card offers "Verify by OTP instead" here. */
  footer?: ReactNode;
  onChanged: () => void;
  onError: (msg: string) => void;
}

const MUTATION = { AADHAAR: SUBMIT_AADHAAR_VERIFICATION, PAN: SUBMIT_PAN_VERIFICATION };

/**
 * Aadhaar or PAN — the number and a photo/PDF of the card go to review
 * together. The card is chosen first and uploaded only on submit, so a typo in
 * the number never leaves an orphan upload behind. With a vendor checking the
 * PAN the card is optional and the answer comes back at once.
 */
export default function DocumentNumberCard({ item, kind, autoCheck = false, footer, onChanged, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const config = DOCUMENT_NUMBER_CONFIG[kind];
  const copy = documentNumberCopy(kind, autoCheck);
  const schema = useMemo(() => makeDocumentNumberSchema(config, t), [config, t]);
  const { control, handleSubmit } = useForm<DocumentNumberValues>({
    resolver: zodResolver(schema),
    defaultValues: blankDocumentNumberValues,
  });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const { upload } = useImagekitBase64Upload();
  const [submit] = useMutation(MUTATION[kind]);
  const onFile = config.onFile(item);
  const id = `verification-${kind.toLowerCase()}`;

  const pick = (chosen: File) => {
    if (isDocumentTooLarge({ size: chosen.size })) {
      onError(t('verification.tooLarge'));
      return;
    }
    setFile(chosen);
  };

  const send = async (values: DocumentNumberValues) => {
    if (!file && copy.cardRequired) {
      onError(t('verification.cardRequired'));
      return;
    }
    setBusy(true);
    try {
      const url = file ? (await upload(file, { folder: '/verifications', allowDocuments: true })).url : null;
      await submit({ variables: { [config.field]: config.toInput(values.value), document_url: url } });
      onChanged();
    } catch (e) {
      onError(submissionErrorMessage(e, t('verification.kycFailed')));
    } finally {
      setBusy(false);
    }
  };

  const onFileLine = onFile ? (
    <Typography variant="body2" data-testid={`${id}-on-file`} sx={{ mt: 0.75 }}>
      {t(config.onFileKey)}: {onFile}
    </Typography>
  ) : null;

  if (isVerificationLocked(item.status)) return <VerificationCardShell item={item}>{onFileLine}</VerificationCardShell>;

  return (
    <VerificationCardShell item={item}>
      {onFileLine}
      <Stack component="form" noValidate spacing={1.25} sx={{ mt: 1.5 }} onSubmit={handleSubmit(send)}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(copy.noteKey)}
        </Typography>
        <Controller
          name="value"
          control={control}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              size="small"
              label={t(config.labelKey)}
              placeholder={t(config.placeholderKey)}
              error={Boolean(fieldState.error)}
              helperText={fieldState.error?.message}
              autoComplete="off"
              fullWidth
              slotProps={{ htmlInput: { 'data-testid': `${id}-number`, inputMode: kind === 'AADHAAR' ? 'numeric' : 'text' } }}
            />
          )}
        />
        <input
          ref={inputRef}
          type="file"
          accept={DOCUMENT_ACCEPT}
          hidden
          data-testid={`${id}-file`}
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = '';
            if (chosen) pick(chosen);
          }}
        />
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<UploadFileIcon />}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            data-testid={`${id}-choose`}
            sx={{ borderRadius: 999, fontWeight: 700 }}
          >
            {file ? t('verification.cardChosen') : t('verification.chooseCard')}
          </DuncitButton>
          {file ? (
            <Typography variant="caption" noWrap sx={{ maxWidth: 200 }} data-testid={`${id}-file-name`}>
              {file.name}
            </Typography>
          ) : null}
        </Stack>
        <DuncitButton
          type="submit"
          variant="contained"
          disabled={busy}
          data-testid={`${id}-submit`}
          sx={{ borderRadius: 999, fontWeight: 700, alignSelf: 'flex-start' }}
        >
          {busy ? t('verification.submitting') : t(copy.submitKey)}
        </DuncitButton>
        {footer}
      </Stack>
    </VerificationCardShell>
  );
}
