import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import {
  makeVenueSpaceSchema,
  SPACE_OTHER,
  SPACE_TABLE,
  type VenueSpaceLimits,
  type VenueSpaceValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { MediaCropDialog } from '@/components/media-crop/MediaCropDialog';
import { ToggleRow } from '@/components/ToggleRow';
import { useMediaUpload } from '@/hooks/useMediaUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { useUploadSettings } from '@/hooks/useUploadSettings';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { SpaceKindField } from './SpaceKindField';
import { SpacePhotoField } from './SpacePhotoField';

/** Where a space's photo is filed, as on the web. */
const SPACE_PHOTO_FOLDER = '/venues/spaces';

interface Props {
  title: string;
  initialValues: VenueSpaceValues;
  limits: VenueSpaceLimits;
  /** The names the venue's other spaces use, in lower case. */
  taken: ReadonlySet<string>;
  saving: boolean;
  /** Why the server refused the last save. */
  error: string | null;
  onSubmit: (space: VenueSpaceValues) => Promise<void>;
  onClose: () => void;
}

/**
 * One space, asked in the order a venue thinks of it: what it is for, then (for
 * a table) the AI switch or (for Other) what it is, its name, how many people,
 * and a photo. Web twin: SpaceForm in `@duncit/availability-calendar`.
 */
export function SpaceSheet({
  title,
  initialValues,
  limits,
  taken,
  saving,
  error,
  onSubmit,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueSpaceSchema(t, limits, taken), [t, limits, taken]);
  const { control, handleSubmit, setValue } = useForm<VenueSpaceValues, unknown, VenueSpaceValues>({
    resolver: formResolver<VenueSpaceValues>(schema),
    defaultValues: initialValues,
    mode: 'onTouched',
  });
  const [kind, photo] = useWatch({ control, name: ['kind', 'photo_url'] });
  const settings = useUploadSettings();
  const upload = useMediaUpload(SPACE_PHOTO_FOLDER, (url) => setValue('photo_url', url));
  const table = kind === SPACE_TABLE;

  const footer = (
    <YStack gap={10}>
      {error ? (
        <Text role="alert" testID="space-error" fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      <XStack gap={10}>
        <YStack flex={1}>
          <DuncitButton
            testID="space-cancel"
            label={t('partners.venueSpaces.cancel')}
            variant="outline"
            tone="neutral"
            fullWidth
            disabled={saving}
            onPress={onClose}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            testID="space-save"
            label={t('partners.venueSpaces.save')}
            fullWidth
            loading={saving}
            onPress={() => fireAndForget(handleSubmit(onSubmit)())}
          />
        </YStack>
      </XStack>
    </YStack>
  );

  return (
    <>
      <DuncitDialog
        // A phone shows one modal at a time: the sheet steps aside while a photo is cropped.
        open={!upload.pending}
        onClose={onClose}
        testID="space-sheet"
        title={title}
        closeLabel={t('partners.venueSpaces.cancel')}
        dismissOnBackdrop={false}
        showCloseButton={!saving}
        footer={footer}
      >
        <YStack gap={16}>
          <SpaceKindField control={control} kinds={limits.space_kinds} />
          {table ? (
            <Controller
              control={control}
              name="ai_enabled"
              render={({ field }) => (
                <YStack
                  testID="space-ai"
                  padding={spacing.md}
                  gap={spacing.xs}
                  borderRadius={radii.md}
                  backgroundColor="$soft"
                >
                  <ToggleRow
                    testID="space-ai-enabled"
                    label={t('partners.venueSpaces.aiTitle')}
                    hint={t('partners.venueSpaces.aiHint')}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  <Text fontSize={12} color="$muted">
                    {t('partners.venueSpaces.aiNeeds')}
                  </Text>
                </YStack>
              )}
            />
          ) : null}
          {kind === SPACE_OTHER ? (
            <FormTextField
              control={control}
              name="kind_other"
              label={t('partners.venueSpaces.other')}
              hint={t('partners.venueSpaces.otherHint')}
              required
            />
          ) : null}
          <FormTextField
            control={control}
            name="label"
            label={t('partners.venueSpaces.name')}
            hint={t(table ? 'partners.venueSpaces.nameHintTable' : 'partners.venueSpaces.nameHint')}
            required
          />
          <FormTextField
            control={control}
            name="capacity"
            label={t('partners.venueSpaces.howMany')}
            hint={t('partners.venueSpaces.howManyHint')}
            keyboardType="number-pad"
            digitsOnly
            required
          />
          <SpacePhotoField
            url={photo}
            busy={upload.uploading}
            error={upload.error}
            onPick={() => fireAndForget(upload.pick(1, ['images']))}
            onRemove={() => setValue('photo_url', '')}
          />
        </YStack>
      </DuncitDialog>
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
    </>
  );
}
