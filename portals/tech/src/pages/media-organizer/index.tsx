import { Alert, Box } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { urlConfigs } from '../../config/url-configs';

/** Where the Media Organizer now lives, in the Uploads console. */
export const MEDIA_ORGANIZER_PATH = '/organizer';

/**
 * The old address of Database > Media Organizer, kept so a bookmark or a
 * shared link still leads somewhere: the organizer moved to the Uploads
 * console, beside every uploaded file it files away.
 * Route: /database/media-organizer
 */
export default function MediaOrganizerMovedPage() {
  const { t } = useTranslation();
  const href = `${urlConfigs.uploadsUrl}${MEDIA_ORGANIZER_PATH}`;

  return (
    <Box data-testid="media-organizer-moved">
      <PageHeader title={t('tech.mediaOrganizer.movedTitle')} sx={{ mb: 2 }} />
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
            data-testid="media-organizer-moved-open"
          >
            {t('tech.mediaOrganizer.movedOpen')}
          </DuncitButton>
        }
      >
        {t('tech.mediaOrganizer.movedBody')}
      </Alert>
    </Box>
  );
}
