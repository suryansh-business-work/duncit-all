import { Controller, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Text } from 'tamagui';
import {
  MAX_COVER_IMAGES,
  POD_COVER_CROP_KEY,
  POD_DESCRIPTION_MIN,
  POD_TITLE_MAX,
} from '@duncit/utils';

import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { MediaUploadField } from './MediaUploadField';

interface Props<T extends FieldValues> {
  control: Control<T>;
  /** The form's title, description and cover media fields. */
  names: Readonly<{ title: Path<T>; description: Path<T>; media: Path<T> }>;
  /** Where picked covers are filed; the picker's default when absent. */
  folder?: string;
  /** Opens the cover picker on a search for this category. */
  subCategoryName?: string | null;
  /** Draws the cover above the title, as Create Pod does. */
  mediaFirst?: boolean;
  /** Shows an example inside the empty title and description, as Create Pod does. */
  placeholders?: boolean;
}

/** Characters typed, counted as the schema counts them: trimmed. */
const trimmedLength = (value: unknown) => (typeof value === 'string' ? value.trim().length : 0);

/** The count at the right of a field's label, so a limit is seen while typing
 * rather than only once it is broken. mWeb twin: HelperWithCount. */
function CharCount({
  text,
  warn = false,
  testID,
}: Readonly<{ text: string; warn?: boolean; testID: string }>) {
  return (
    <Text
      testID={testID}
      fontSize={12}
      color={warn ? '$danger' : '$muted'}
      fontVariant={['tabular-nums']}
    >
      {text}
    </Text>
  );
}

/**
 * The title and description card and the cover media card: what a pod is
 * called and looks like, in Create Pod (cover first) and the club's Auto Pod editor.
 */
export function PodBasicsCards<T extends FieldValues>({
  control,
  names,
  folder,
  subCategoryName,
  mediaFirst = false,
  placeholders = false,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const titleLength = trimmedLength(useWatch({ control, name: names.title }));
  const descriptionLength = trimmedLength(useWatch({ control, name: names.description }));
  const basics = (
    <SurfaceCard gap={12}>
      <FormTextField
        control={control}
        name={names.title}
        label={t('mweb.createPod.podTitleLabel')}
        placeholder={placeholders ? t('mweb.createPod.podTitlePlaceholder') : undefined}
        required
        hint={t('mweb.createPod.podTitleHint')}
        maxLength={POD_TITLE_MAX}
        labelAction={
          <CharCount
            testID="pod-title-count"
            text={t('mweb.createPod.charCount', {
              vars: { count: titleLength, max: POD_TITLE_MAX },
            })}
            warn={titleLength >= POD_TITLE_MAX}
          />
        }
      />
      <FormTextField
        control={control}
        name={names.description}
        label={t('mweb.createPod.podDescriptionLabel')}
        placeholder={placeholders ? t('mweb.createPod.podDescriptionPlaceholder') : undefined}
        multiline
        required
        hint={t('mweb.createPod.podDescriptionHint')}
        labelAction={
          descriptionLength < POD_DESCRIPTION_MIN ? (
            <CharCount
              testID="pod-description-count"
              text={t('mweb.createPod.descriptionMinHint', {
                vars: { min: POD_DESCRIPTION_MIN },
              })}
            />
          ) : undefined
        }
      />
    </SurfaceCard>
  );
  const media = (
    <SurfaceCard>
      <Controller
        control={control}
        name={names.media}
        render={({ field, fieldState }) => (
          <MediaUploadField
            value={typeof field.value === 'string' ? field.value : ''}
            onChange={field.onChange}
            error={fieldState.error?.message}
            required
            folder={folder}
            subCategoryName={subCategoryName}
            maxImages={MAX_COVER_IMAGES}
            cropKey={POD_COVER_CROP_KEY}
          />
        )}
      />
    </SurfaceCard>
  );
  return (
    <>
      {mediaFirst ? media : basics}
      {mediaFirst ? basics : media}
    </>
  );
}
