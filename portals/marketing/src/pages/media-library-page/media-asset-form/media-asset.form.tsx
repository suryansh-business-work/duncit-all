import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { RhfImage } from '../../occasions-page/rhf-fields';
import { FAMILY_ACCEPT, KIND_HINT, KIND_LABEL, MEDIA_KINDS, STORAGE_CHOICES, STORAGE_LABEL, UPLOAD_FOLDER, familyOf } from '../copy';
import type { MediaAssetKind } from '../queries';
import MediaFileField from './MediaFileField';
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

/** The kinds a file may be filed under: any when adding; once added, only those of the same sort (a video stays a video). */
const kindsFor = (mode: MediaAssetFormProps['mode'], kind: MediaAssetKind) => (mode === 'add' ? MEDIA_KINDS : MEDIA_KINDS.filter((option) => familyOf(option) === familyOf(kind)));

/**
 * One Media Library file: the file (uploaded, picked from Pexels, a pasted
 * public link or a Google Drive file link — adding only) and where it is kept,
 * its name, what it is for and its tags.
 */
export default function MediaAssetForm({ mode, folderName = '', defaultValues, busy, onSubmit, onCancel }: Readonly<MediaAssetFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => mediaAssetSchema(t, mode), [t, mode]);
  const { control, handleSubmit, getValues, setValue } = useForm<MediaAssetFormValues>({
    defaultValues,
    resolver: zodResolver(schema),
    mode: 'onChange',
  });
  const url = useWatch({ control, name: 'url' });
  const kind = useWatch({ control, name: 'kind' });
  const storage = useWatch({ control, name: 'storage' });
  const family = familyOf(kind);
  const kinds = useMemo(() => kindsFor(mode, defaultValues.kind), [mode, defaultValues.kind]);

  useEffect(() => {
    // A fresh picture names itself from its file until a person types a name.
    if (mode === 'add' && url && !getValues('name').trim()) setValue('name', nameFromUrl(url), { shouldValidate: true });
  }, [mode, url, getValues, setValue]);

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} aria-label={t('marketing.mediaLibrary.formLabel')} data-testid="media-asset-form">
      <Stack spacing={2}>
        {mode === 'add' && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="media-asset-folder">
            {folderName ? t('marketing.mediaLibrary.savedIn', { vars: { folder: folderName } }) : t('marketing.mediaLibrary.savedAtTop')}
          </Typography>
        )}
        <RhfTextField control={control} name="name" label={t('marketing.mediaLibrary.name')} hint={t('marketing.mediaLibrary.nameHint')} disabled={busy} required />
        <RhfTextField control={control} name="kind" select label={t('marketing.mediaLibrary.kind')} hint={t(KIND_HINT[kind])} disabled={busy} required>
          {kinds.map((option) => (
            <MenuItem key={option} value={option}>
              {t(KIND_LABEL[option])}
            </MenuItem>
          ))}
        </RhfTextField>
        {mode === 'add' && (
          <RhfTextField control={control} name="storage" select label={t('marketing.mediaLibrary.storage')} hint={t('marketing.mediaLibrary.storageHint')} disabled={busy} required>
            {STORAGE_CHOICES.map((option) => (
              <MenuItem key={option} value={option}>
                {t(STORAGE_LABEL[option])}
              </MenuItem>
            ))}
          </RhfTextField>
        )}
        {mode === 'add' && family === 'image' && (
          <RhfImage control={control} name="url" label={t('marketing.mediaLibrary.image')} hint={t('marketing.mediaLibrary.imageHint')} folder={UPLOAD_FOLDER[storage]} accept={FAMILY_ACCEPT.image} />
        )}
        {mode === 'add' && family !== 'image' && <MediaFileField key={family} control={control} accept={FAMILY_ACCEPT[family]} folder={UPLOAD_FOLDER[storage]} disabled={busy} />}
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
