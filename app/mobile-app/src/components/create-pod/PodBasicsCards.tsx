import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { MAX_COVER_IMAGES, POD_COVER_CROP_KEY } from '@duncit/utils';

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
}

/**
 * The title and description card, then the cover media card: what a pod is
 * called and looks like, the same in Create Pod and the club's Auto Pod editor.
 */
export function PodBasicsCards<T extends FieldValues>({
  control,
  names,
  folder,
  subCategoryName,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <>
      <SurfaceCard gap={14}>
        <FormTextField
          control={control}
          name={names.title}
          label={t('mweb.createPod.podTitleLabel')}
          required
          hint={t('mweb.createPod.podTitleHint')}
        />
        <FormTextField
          control={control}
          name={names.description}
          label={t('mweb.createPod.podDescriptionLabel')}
          multiline
          required
          hint={t('mweb.createPod.podDescriptionHint')}
        />
      </SurfaceCard>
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
    </>
  );
}
