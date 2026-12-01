import { useTranslation } from '@duncit/shell';
import ConsoleMoved from '../../components/ConsoleMoved';
import { urlConfigs } from '../../config/url-configs';

/** Where the Media Organizer now lives, in the Uploads console. */
export const MEDIA_ORGANIZER_PATH = '/organizer';

/**
 * The old address of Database > Media Organizer: the organizer moved to the
 * Uploads console, beside every uploaded file it files away.
 * Route: /database/media-organizer
 */
export default function MediaOrganizerMovedPage() {
  const { t } = useTranslation();
  return (
    <ConsoleMoved
      title={t('tech.mediaOrganizer.movedTitle')}
      body={t('tech.mediaOrganizer.movedBody')}
      open={t('tech.mediaOrganizer.movedOpen')}
      href={`${urlConfigs.uploadsUrl}${MEDIA_ORGANIZER_PATH}`}
      testId="media-organizer-moved"
    />
  );
}
