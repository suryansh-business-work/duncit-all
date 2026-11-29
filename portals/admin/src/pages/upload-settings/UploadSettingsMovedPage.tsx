import { Alert, Box } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { urlConfigs } from '../../config/url-configs';

/**
 * The old address of an Upload Settings page, kept so a bookmark or a shared
 * link still leads somewhere: the settings moved to the Uploads console, beside
 * every uploaded file they govern. `to` is the same page's path there.
 * Routes: /upload-settings/portals, /upload-settings/mobile, /upload-settings/mweb
 */
export default function UploadSettingsMovedPage({ to }: Readonly<{ to: string }>) {
  const { t } = useTranslation();
  const href = `${urlConfigs.uploadsUrl}${to}`;

  return (
    <Box data-testid="upload-settings-moved">
      <PageHeader title={t('admin.uploads.movedTitle')} sx={{ mb: 2 }} />
      <Alert
        severity="info"
        action={
          <DuncitButton
            variant="contained"
            size="small"
            startIcon={<OpenInNewIcon />}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="upload-settings-moved-open"
          >
            {t('admin.uploads.movedOpen')}
          </DuncitButton>
        }
      >
        {t('admin.uploads.movedBody')}
      </Alert>
    </Box>
  );
}
