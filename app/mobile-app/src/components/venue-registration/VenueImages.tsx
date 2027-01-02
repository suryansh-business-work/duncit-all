import { Text, XStack, YStack } from 'tamagui';

import { radii, spacing } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Where a venue's pictures are filed, as on the web. */
const COVER_FOLDER = '/venues/cover';
const GALLERY_FOLDER = '/venues/gallery';
/** How many library pictures one trip may bring back. */
const GALLERY_PICK = 5;
const THUMB = 92;

interface Props {
  cover: string;
  coverError?: string;
  gallery: string[];
  onCover: (url: string) => void;
  /** One more picture for the gallery; several may land one after another. */
  onGalleryAdd: (url: string) => void;
  onGalleryRemove: (url: string) => void;
}

/** The cover and the other pictures of the venue. Web twin: VenueImagesField. */
export function VenueImages({
  cover,
  coverError,
  gallery,
  onCover,
  onGalleryAdd,
  onGalleryRemove,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const settings = useUploadSettings();
  const coverUpload = useMediaUpload(COVER_FOLDER, onCover);
  const galleryUpload = useMediaUpload(GALLERY_FOLDER, onGalleryAdd);
  const upload = coverUpload.pending ? coverUpload : galleryUpload;

  return (
    <YStack gap={spacing.fieldField}>
      <YStack gap={spacing.labelField}>
        <FieldLabel
          label={t('partners.registerVenuePage.coverImage')}
          required
          testID="venue-cover"
        />
        {cover ? (
          <YStack borderRadius={radii.xs} overflow="hidden" backgroundColor="$soft">
            <AppImage
              testID="venue-cover-image"
              source={{ uri: cover }}
              accessibilityLabel={t('partners.registerVenuePage.venueCover')}
              resizeMode="contain"
              style={{ width: '100%', aspectRatio: 16 / 9 }}
            />
          </YStack>
        ) : null}
        <DuncitButton
          testID="venue-cover-pick"
          label={t(
            cover
              ? 'partners.registerVenuePage.changeCoverImage'
              : 'partners.registerVenuePage.uploadCoverImage',
          )}
          variant="outline"
          tone="neutral"
          loading={coverUpload.uploading}
          onPress={() => fireAndForget(coverUpload.pick(1, ['images']))}
        />
        <FieldError message={coverUpload.error ?? coverError} testID="venue-cover-error" />
      </YStack>
      <YStack gap={spacing.labelField}>
        <FieldLabel label={t('partners.registerVenuePage.otherImages')} testID="venue-gallery" />
        <XStack gap={10} flexWrap="wrap">
          {gallery.map((url, index) => (
            <YStack key={url} gap={4} alignItems="center">
              <AppImage
                testID={`venue-gallery-${index}`}
                source={{ uri: url }}
                accessibilityLabel={t('partners.registerVenuePage.venueGallery')}
                style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
              />
              <DuncitButton
                testID={`venue-gallery-${index}-remove`}
                label={t('partners.registerVenuePage.removeImage')}
                variant="ghost"
                tone="danger"
                size="sm"
                onPress={() => onGalleryRemove(url)}
              />
            </YStack>
          ))}
        </XStack>
        <DuncitButton
          testID="venue-gallery-pick"
          label={t('partners.registerVenuePage.addImage')}
          variant="outline"
          tone="neutral"
          loading={galleryUpload.uploading}
          onPress={() => fireAndForget(galleryUpload.pick(GALLERY_PICK, ['images']))}
        />
        <FieldError message={galleryUpload.error} testID="venue-gallery-error" />
        <Text fontSize={12} color="$muted">
          {t('partners.registerVenuePage.hints.gallery')}
        </Text>
      </YStack>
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
