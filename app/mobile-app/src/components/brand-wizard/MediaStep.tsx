import { useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';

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
import type { BrandWizardFormApi } from './useBrandWizardForm';

/** Where a brand's pictures and documents are filed, as on the web. */
export const BRAND_MEDIA_FOLDER = '/brands/media';

const SLOTS = [
  { field: 'logo_url', label: 'partners.ecommBrandPage.logo', id: 'logo', ratio: 1 },
  {
    field: 'cover_image_url',
    label: 'partners.ecommBrandPage.coverImage',
    id: 'cover',
    ratio: 16 / 9,
  },
] as const;

type Slot = (typeof SLOTS)[number];

interface SlotProps {
  slot: Slot;
  form: BrandWizardFormApi;
  locked: boolean;
}

/** One picture: its preview, upload or change, and remove. */
function MediaSlot({ slot, form, locked }: Readonly<SlotProps>) {
  const { t } = useTranslation();
  const settings = useUploadSettings();
  const url = useWatch({ control: form.control, name: slot.field });
  const save = (next: string) =>
    form.setValue(slot.field, next, { shouldDirty: true, shouldValidate: true });
  const upload = useMediaUpload(BRAND_MEDIA_FOLDER, save);
  const testID = `brand-wizard-${slot.id}`;
  const label = t(slot.label);
  const pickLabel = t(url ? 'partners.brandWizard.media.change' : 'partners.becomeHostPage.upload');
  return (
    <YStack gap={8}>
      <FieldLabel label={label} required={slot.id === 'logo'} testID={testID} />
      {url ? (
        <YStack
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
          width={slot.id === 'logo' ? 120 : '100%'}
        >
          <AppImage
            testID={`${testID}-image`}
            source={{ uri: url }}
            accessibilityLabel={label}
            resizeMode="contain"
            style={{ width: '100%', aspectRatio: slot.ratio }}
          />
        </YStack>
      ) : null}
      {locked ? null : (
        <YStack
          gap={8}
          {...(url
            ? null
            : {
                padding: 24,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: '$primary',
                borderRadius: radii.xs,
              })}
        >
          <DuncitButton
            testID={`${testID}-pick`}
            label={pickLabel}
            accessibilityLabel={`${pickLabel}, ${label}`}
            variant={url ? 'soft' : 'outline'}
            tone="neutral"
            fullWidth
            loading={upload.uploading}
            onPress={() => fireAndForget(upload.pick(1, ['images']))}
          />
          {url ? (
            <DuncitButton
              testID={`${testID}-remove`}
              label={t('partners.ecommBrandPage.remove')}
              accessibilityLabel={`${t('partners.ecommBrandPage.remove')}, ${label}`}
              variant="ghost"
              tone="danger"
              size="sm"
              onPress={() => save('')}
            />
          ) : null}
        </YStack>
      )}
      <FieldError message={upload.error} testID={`${testID}-error`} />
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

/** The logo (required) and the cover shown on the brand page. Web twin: MediaStep. */
export function MediaStep({
  form,
  locked,
}: Readonly<{ form: BrandWizardFormApi; locked: boolean }>) {
  const { t } = useTranslation();
  const logo = useWatch({ control: form.control, name: 'logo_url' });
  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.media.intro')}
      </Text>
      {SLOTS.map((slot) => (
        <MediaSlot key={slot.id} slot={slot} form={form} locked={locked} />
      ))}
      {logo ? null : (
        <Text fontSize={13} color="$warning" testID="brand-wizard-logo-missing">
          {t('partners.brandWizard.media.logoRequired')}
        </Text>
      )}
    </>
  );
}
