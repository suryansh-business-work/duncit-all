import { Text, YStack } from 'tamagui';
import type { AdMediaType } from '@duncit/forms/schemas';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { Field } from '@/components/Field';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Where ad pictures and videos are filed, as on the web. */
export const AD_MEDIA_FOLDER = '/ads';

/** Each wording is its own catalogue row: a sentence is never built around the noun. */
const WORDS = {
  IMAGE: {
    upload: 'adRequest.media.uploadImage',
    replace: 'adRequest.media.replaceImage',
    hint: 'adRequest.media.hintImage',
    pick: 'images',
  },
  VIDEO: {
    upload: 'adRequest.media.uploadVideo',
    replace: 'adRequest.media.replaceVideo',
    hint: 'adRequest.media.hintVideo',
    pick: 'videos',
  },
} as const;

interface Props {
  adType: AdMediaType;
  value: string;
  error: string | undefined;
  onChange: (url: string) => void;
}

/** The ad's picture or video, uploaded from the phone. Web twin: AdMediaField. */
export function AdMediaField({ adType, value, error, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const settings = useUploadSettings();
  const upload = useMediaUpload(AD_MEDIA_FOLDER, onChange);
  const words = WORDS[adType];
  const label = t('adRequest.media.label');
  const button = t(value ? words.replace : words.upload);
  return (
    <Field
      label={label}
      required
      hint={t(words.hint)}
      error={error ?? upload.error}
      testID="ad-media"
    >
      <YStack gap={10} alignItems="flex-start">
        {value && adType === 'IMAGE' ? (
          <AppImage
            source={{ uri: value }}
            accessibilityLabel={t('adRequest.media.previewAlt')}
            resizeMode="contain"
            style={{ width: '100%', aspectRatio: 16 / 9 }}
            testID="ad-media-preview"
          />
        ) : null}
        {value && adType === 'VIDEO' ? (
          <Text fontSize={12} color="$muted" numberOfLines={2} testID="ad-media-video">
            {value}
          </Text>
        ) : null}
        <DuncitButton
          label={button}
          variant="outline"
          size="sm"
          loading={upload.uploading}
          testID="ad-media-upload"
          onPress={() => fireAndForget(upload.pick(1, [words.pick]))}
        />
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
    </Field>
  );
}
