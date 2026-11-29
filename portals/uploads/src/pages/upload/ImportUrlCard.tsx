import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { errorMessage } from '../../lib/format';
import { storeOfUrl } from '../../lib/media-url';
import { graphqlUrl } from '../../runtime';
import { ImportForm, toImportInput, type ImportFormOutput } from './import-form';
import { IMPORT_UPLOAD_FROM_URL, type ImportUploadData, type ImportUploadVars } from './queries';
import StoreResult from './StoreResult';

/**
 * Import from URL: the server fetches a public https link (SSRF-safe, size
 * capped by Upload Settings) and stores it in the chosen folder. Only the
 * UPLOADS write roles may; the server says so to anyone else.
 */
export default function ImportUrlCard({ folder }: Readonly<{ folder: string }>) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<string | null>(null);
  const [importUpload, { data, loading }] = useMutation<ImportUploadData, ImportUploadVars>(IMPORT_UPLOAD_FROM_URL);
  const stored = data?.importUploadFromUrl;

  const submit = async (values: ImportFormOutput) => {
    setFailure(null);
    try {
      await importUpload({ variables: toImportInput(values, folder) });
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
        {stored ? <StoreResult url={stored.url} store={storeOfUrl(stored.url, graphqlUrl)} /> : null}
      </Stack>
    </SectionCard>
  );
}
