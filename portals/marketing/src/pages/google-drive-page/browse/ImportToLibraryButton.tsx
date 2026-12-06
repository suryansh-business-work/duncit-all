import { useMutation } from '@apollo/client/react';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { IMPORT_GOOGLE_DRIVE_FILES, type DriveFile, type DriveImportOutcome } from '../queries';

/**
 * Copies one Drive picture, video or sound file into the Media Library, where
 * banners and reels can use it. The server streams it through the library's
 * own add, under its byte caps; its answer says whether it went in, and why not.
 */
export default function ImportToLibraryButton({ file }: Readonly<{ file: Pick<DriveFile, 'id' | 'name'> }>) {
  const { t } = useTranslation();
  const [importFiles, { loading }] = useMutation<{ importGoogleDriveFilesToMediaLibrary: DriveImportOutcome[] }>(IMPORT_GOOGLE_DRIVE_FILES);

  const run = async () => {
    try {
      const { data } = await importFiles({ variables: { input: { files: [file.id] } } });
      const outcome = data?.importGoogleDriveFilesToMediaLibrary[0];
      if (outcome?.ok) notify(t('marketing.googleDrive.imported', { vars: { name: file.name } }), 'success');
      else notify(outcome?.error || t('marketing.googleDrive.importFailed'), 'error');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return (
    <DuncitButton variant="outlined" startIcon={<AddPhotoAlternateIcon />} loading={loading} onClick={run} data-testid="drive-import">
      {t('marketing.googleDrive.importToLibrary')}
    </DuncitButton>
  );
}
