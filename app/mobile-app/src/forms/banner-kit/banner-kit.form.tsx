import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import {
  BANNER_KIT_LIMITS,
  makeBannerKitSchema,
  type BannerKitValues,
} from '@duncit/forms/schemas';

import { Accordion } from '@/components/details/Accordion';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScreenFooter } from '@/components/ScreenFooter';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { BannerKitIdentityFields } from './BannerKitIdentityFields';
import { BannerKitPhotosField } from './BannerKitPhotosField';
import { BannerKitPreview } from './BannerKitPreview';
import { BannerKitWordsFields } from './BannerKitWordsFields';
import {
  BANNER_KIT_FOLDER,
  toBannerKitValues,
  type BannerKitData,
  type BannerKitEntity,
} from './banner-kit.types';

export interface BannerKitFormProps {
  entity: BannerKitEntity;
  /** The venue's or the host's name, as the preview shows it. */
  name: string;
  kit: BannerKitData;
  /** Persists the kit; rejects when the server refuses. */
  onSave: (values: BannerKitValues) => Promise<void>;
}

/**
 * A venue's or a host's banner kit with a live look at its slide — the RN twin
 * of @duncit/shell's BannerKitForm, checked by the same shared schema. A
 * venue's photos are its space; a host's are portraits plus past-event photos.
 * The server checks every rule again on save.
 */
export function BannerKitForm({ entity, name, kit, onSave }: Readonly<BannerKitFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBannerKitSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<
    BannerKitValues,
    unknown,
    BannerKitValues
  >({
    resolver: formResolver<BannerKitValues>(schema),
    defaultValues: toBannerKitValues(kit),
    mode: 'onTouched',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folder = BANNER_KIT_FOLDER[entity];
  const barRoom = useMeasuredHeight();
  const [wordsOpen, setWordsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [tagline, brandColor] = useWatch({ control, name: ['tagline', 'brand_color'] });
  const { errors } = formState;
  // A folded field that fails the check is shown, never left hidden.
  const wordsInvalid = Boolean(errors.tagline ?? errors.bio ?? errors.brand_color);

  // A saved or refreshed kit comes back from the server: show what is stored.
  useEffect(() => reset(toBannerKitValues(kit)), [kit, reset]);

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await onSave(values);
      setSaved(true);
    } catch (e) {
      setError(toErrorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  return (
    <YStack gap={16} testID="banner-kit-form">
      <SurfaceCard>
        <BannerKitIdentityFields control={control} folder={folder} />
      </SurfaceCard>
      <SurfaceCard gap={20}>
        <BannerKitPhotosField
          control={control}
          name="photos"
          label={
            entity === 'VENUE' ? t('shell.bannerKit.venuePhotos') : t('shell.bannerKit.hostPhotos')
          }
          hint={
            entity === 'VENUE'
              ? t('shell.bannerKit.venuePhotosHint')
              : t('shell.bannerKit.hostPhotosHint')
          }
          max={BANNER_KIT_LIMITS.photos}
          folder={folder}
          suggested={kit.suggested_photos}
        />
        {entity === 'HOST' ? (
          <BannerKitPhotosField
            control={control}
            name="event_photos"
            label={t('shell.bannerKit.eventPhotos')}
            hint={t('shell.bannerKit.eventPhotosHint')}
            max={BANNER_KIT_LIMITS.eventPhotos}
            folder={folder}
          />
        ) : null}
      </SurfaceCard>
      <YStack>
        <Accordion
          testID="banner-kit-words"
          icon="text-fields"
          title={[
            t('shell.bannerKit.tagline'),
            t('shell.bannerKit.bio'),
            t('shell.bannerKit.brandColor'),
          ].join(', ')}
          hint={[tagline, brandColor].filter(Boolean).join(' · ')}
          open={wordsOpen || wordsInvalid}
          onToggle={() => setWordsOpen((open) => !open)}
          error={wordsInvalid}
        >
          <BannerKitWordsFields control={control} />
        </Accordion>
        <Accordion
          testID="banner-kit-preview-fold"
          icon="visibility"
          title={t('shell.bannerKit.preview')}
          open={previewOpen}
          onToggle={() => setPreviewOpen((open) => !open)}
        >
          <BannerKitPreview entity={entity} name={name} control={control} />
        </Accordion>
      </YStack>
      {/* The save bar floats over the screen's foot. */}
      <YStack testID="banner-kit-bar-room" height={barRoom.height} />
      <ScreenFooter>
        <PinnedBottomBar testID="banner-kit-footer" onLayout={barRoom.onLayout}>
          <YStack flex={1} gap={8}>
            {error ? (
              <Text role="alert" testID="banner-kit-error" fontSize={13} color="$danger">
                {error}
              </Text>
            ) : null}
            {saved ? (
              <Text role="status" testID="banner-kit-saved" fontSize={13} color="$success">
                {t('shell.bannerKit.saved')}
              </Text>
            ) : null}
            <PrimaryButton
              testID="banner-kit-save"
              label={saving ? t('shell.common.saving') : t('shell.common.save')}
              onPress={() => fireAndForget(submit())}
              disabled={saving}
              loading={saving}
            />
          </YStack>
        </PinnedBottomBar>
      </ScreenFooter>
    </YStack>
  );
}
