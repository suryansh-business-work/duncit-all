import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { IMPORT_LIMITS, importFormDefaults, makeImportSchema, type ImportFormOutput, type ImportFormValues } from './import.types';

export interface ImportFormProps {
  importing: boolean;
  /** The server's answer when it refused the import. */
  errorMessage: string | null;
  onSubmit: (values: ImportFormOutput) => void;
}

/** A public https link for the server to fetch and store, and an optional file name. */
export default function ImportForm({ importing, errorMessage, onSubmit }: Readonly<ImportFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeImportSchema(t), [t]);
  const { control, handleSubmit } = useForm<ImportFormValues, unknown, ImportFormOutput>({
    defaultValues: importFormDefaults,
    resolver: zodResolver(schema) as Resolver<ImportFormValues, unknown, ImportFormOutput>,
    mode: 'onTouched',
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={1.5}>
        {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
        <RhfTextField
          control={control}
          name="url"
          type="url"
          label={t('uploads.import.url')}
          hint={t('uploads.import.urlHint')}
          required
          size="small"
          slotProps={{ htmlInput: { maxLength: IMPORT_LIMITS.urlMax, inputMode: 'url' } }}
        />
        <RhfTextField
          control={control}
          name="file_name"
          label={t('uploads.import.fileName')}
          hint={t('uploads.import.fileNameHint')}
          size="small"
          slotProps={{ htmlInput: { maxLength: IMPORT_LIMITS.fileNameMax } }}
        />
        <DuncitButton
          type="submit"
          variant="contained"
          startIcon={<CloudDownloadIcon />}
          disabled={importing}
          sx={{ alignSelf: 'flex-start' }}
          data-testid="uploads-import-submit"
        >
          {importing ? t('uploads.import.importing') : t('uploads.import.submit')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
