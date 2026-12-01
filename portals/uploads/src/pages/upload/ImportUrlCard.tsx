import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { errorMessage } from '../../lib/format';
import { ImportForm, toImportInput, type ImportFormOutput } from './import-form';
import { IMPORT_UPLOAD_FROM_URL, keepVariables, type ImportUploadData, type ImportUploadVars, type KeepOptions } from './queries';
import StoreResult from './StoreResult';

interface ImportUrlCardProps {
  folder: string;
  keep: KeepOptions;
}

/**
 * Import from URL: the server fetches a public https link (SSRF-safe, size
 * capped by Upload Settings) and stores it in the chosen folder and store. Only
 * the UPLOADS write roles may; the server says so to anyone else.
 */
export default function ImportUrlCard({ folder, keep }: Readonly<ImportUrlCardProps>) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<string | null>(null);
  const [importUpload, { data, loading }] = useMutation<ImportUploadData, ImportUploadVars>(IMPORT_UPLOAD_FROM_URL);
  const stored = data?.importUploadFromUrl;

  const submit = async (values: ImportFormOutput) => {
    setFailure(null);
    try {
      await importUpload({ variables: { ...toImportInput(values, folder), ...keepVariables(keep) } });
      notifySuccess(t('uploads.import.done'));
    } catch (error: unknown) {
      setFailure(errorMessage(error, t('uploads.import.failed')));
    }
  };

  return (
    <SectionCard title={t('uploads.import.title')}>
      <Stack spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('uploads.import.hint')}
        </Typography>
        <ImportForm importing={loading} errorMessage={failure} onSubmit={submit} />
        {stored ? <StoreResult file={stored} /> : null}
      </Stack>
    </SectionCard>
  );
}
