import { useWatch } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { ListingFormApi } from './useListingForm';

/** Where a listing's pictures are filed, as on the web. */
export const PRODUCT_MEDIA_FOLDER = '/partner-products';
/** How many library pictures one trip may bring back. */
const PICK_LIMIT = 5;
const THUMB = 92;

/** One variant's pictures; the first is the one shoppers see. */
export function VariantImages({ form, index }: Readonly<{ form: ListingFormApi; index: number }>) {
  const { t } = useTranslation();
  const settings = useUploadSettings();
  const name = `variants.${index}.image_urls` as const;
  const images = useWatch({ control: form.control, name });
  const error = form.formState.errors.variants?.[index]?.image_urls;
  const save = (urls: string[]) =>
    form.setValue(name, urls, { shouldDirty: true, shouldValidate: true });
  // Read at landing time: several pictures of one pick arrive one after another.
  const upload = useMediaUpload(PRODUCT_MEDIA_FOLDER, (url) =>
    save([...new Set([...form.getValues(name), url])]),
  );
  const testID = `listing-variant-${index}-images`;
  const remove = t('partners.registerVenuePage.removeImage');
  return (
    <YStack gap={8}>
      <FieldLabel label={t('partners.listProductsPage.variantImages')} required testID={testID} />
      {images.length > 0 ? (
        <XStack gap={10} flexWrap="wrap">
          {images.map((url, position) => (
            <YStack key={url} gap={4} alignItems="center">
              <AppImage
                testID={`${testID}-${position}`}
                source={{ uri: url }}
                accessibilityLabel={t('partners.listProductsPage.variant')}
                style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
              />
              <DuncitButton
                label={remove}
                accessibilityLabel={`${remove} ${position + 1}`}
                variant="ghost"
                tone="danger"
                size="sm"
                testID={`${testID}-${position}-remove`}
                onPress={() => save(images.filter((item) => item !== url))}
              />
            </YStack>
          ))}
        </XStack>
      ) : null}
      <DuncitButton
        label={t('partners.listProductsPage.addVariantImage')}
        variant="outline"
        tone="neutral"
        loading={upload.uploading}
        testID={`${testID}-pick`}
        onPress={() => fireAndForget(upload.pick(PICK_LIMIT, ['images']))}
      />
      <FieldError
        message={upload.error ?? error?.message ?? error?.root?.message}
        testID={`${testID}-error`}
      />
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
