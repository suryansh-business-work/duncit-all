import { Controller, type Control } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { cleanTags, type MediaAssetFormValues } from './media-asset.types';

interface Props {
  control: Control<MediaAssetFormValues>;
  disabled: boolean;
}

/** Free-typed tags as chips: Enter (or leaving the field) adds one, a chip's × removes it, repeats collapse. */
export default function TagsField({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="tags"
      render={({ field, fieldState }) => (
        <Autocomplete<string, true, false, true>
          multiple
          freeSolo
          autoSelect
          options={[]}
          value={field.value}
          disabled={disabled}
          onChange={(_event, next) => field.onChange(cleanTags(next))}
          onBlur={field.onBlur}
          data-testid="media-asset-tags"
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={field.ref}
              label={t('marketing.mediaLibrary.tags')}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? t('marketing.mediaLibrary.tagsHint')}
            />
          )}
        />
      )}
    />
  );
}
