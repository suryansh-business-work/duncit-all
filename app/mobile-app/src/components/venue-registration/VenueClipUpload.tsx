import { YStack } from 'tamagui';
import { VENUE_VIDEO_FOLDER } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  /** Whose video it is, for the button's full name. */
  name: string;
  onUploaded: (url: string) => void;
}

/** A clip from the phone's library, uploaded and compressed like every other video. */
export function VenueClipUpload({ name, onUploaded }: Readonly<Props>) {
  const { t } = useTranslation();
  const settings = useUploadSettings();
  const upload = useMediaUpload(VENUE_VIDEO_FOLDER, onUploaded);
  return (
    <YStack gap={6}>
      <DuncitButton
        testID="venue-video-upload"
        label={t('venueFoodOwner.videos.upload')}
        accessibilityLabel={t('venueFoodOwner.videos.uploadFor', { vars: { name } })}
        variant="outline"
        tone="neutral"
        loading={upload.uploading}
        onPress={() => fireAndForget(upload.pick(1, ['videos']))}
      />
      <FieldError message={upload.error} testID="venue-video-upload-error" />
      <MediaCropDialog
        media={upload.pending}
        settings={settings}
        uploading={upload.uploading}
        stage={upload.stage}
        progress={upload.progress}
        error={upload.error}
        onConfirm={upload.confirm}
        onCancel={upload.cancel}
      />
    </YStack>
  );
}
