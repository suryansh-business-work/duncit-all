import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { RhfImage } from '../../occasions-page/rhf-fields';
import { KIND_HINT, KIND_LABEL, MEDIA_KINDS } from '../copy';
import TagsField from './TagsField';
import { mediaAssetSchema, nameFromUrl, type MediaAssetFormProps, type MediaAssetFormValues } from './media-asset.types';

export {
  blankMediaAssetValues,
  cleanTags,
  mediaAssetSchema,
  mediaAssetValuesOf,
  nameFromUrl,
  toAddMediaInput,
  toUpdateMediaInput,
} from './media-asset.types';

/** Where an upload from this form lands on the CDN. */
const UPLOAD_FOLDER = '/marketing/media_library';

/**
 * One Media Library image: the picture (uploaded, picked from Pexels or a
 * pasted public link — adding only), its name, what it is for and its tags.
 */
export default function MediaAssetForm({ mode, defaultValues, busy, onSubmit, onCancel }: Readonly<MediaAssetFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => mediaAssetSchema(t, mode), [t, mode]);
  const { control, handleSubmit, getValues, setValue } = useForm<MediaAssetFormValues>({
    defaultValues,
    resolver: zodResolver(schema),
    mode: 'onChange',
  });
  const url = useWatch({ control, name: 'url' });
  const kind = useWatch({ control, name: 'kind' });

  useEffect(() => {
    // A fresh picture names itself from its file until a person types a name.
    if (mode === 'add' && url && !getValues('name').trim()) setValue('name', nameFromUrl(url), { shouldValidate: true });
  }, [mode, url, getValues, setValue]);

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} aria-label={t('marketing.mediaLibrary.formLabel')} data-testid="media-asset-form">
      <Stack spacing={2}>
        {mode === 'add' && (
          <RhfImage control={control} name="url" label={t('marketing.mediaLibrary.image')} hint={t('marketing.mediaLibrary.imageHint')} folder={UPLOAD_FOLDER} />
        )}
        <RhfTextField control={control} name="name" label={t('marketing.mediaLibrary.name')} hint={t('marketing.mediaLibrary.nameHint')} disabled={busy} required />
        <RhfTextField control={control} name="kind" select label={t('marketing.mediaLibrary.kind')} hint={t(KIND_HINT[kind])} disabled={busy} required>
          {MEDIA_KINDS.map((option) => (
            <MenuItem key={option} value={option}>
              {t(KIND_LABEL[option])}
            </MenuItem>
          ))}
        </RhfTextField>
        <TagsField control={control} disabled={busy} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={busy} data-testid="media-asset-cancel">
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="media-asset-save">
            {mode === 'add' ? t('marketing.mediaLibrary.add') : t('marketing.mediaLibrary.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
