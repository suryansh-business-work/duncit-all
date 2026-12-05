import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { FOLDER_SOURCE_HINT, FOLDER_SOURCE_LABEL, FOLDER_SOURCES, STORAGE_CHOICES, STORAGE_LABEL } from '../copy';
import { mediaFolderSchema, type MediaFolderFormProps, type MediaFolderFormValues } from './media-folder.types';

export { blankMediaFolderValues, mediaFolderSchema, mediaFolderValuesOf, toCreateFolderInput, toUpdateFolderInput } from './media-folder.types';

/**
 * One Media Library folder: its name and what it is — a library folder whose
 * files are kept on ImageKit, the VPS or whichever fits, or a Google Drive
 * folder shown live from its link.
 */
export default function MediaFolderForm({ mode, defaultValues, busy, onSubmit, onCancel }: Readonly<MediaFolderFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => mediaFolderSchema(t, mode), [t, mode]);
  const { control, handleSubmit } = useForm<MediaFolderFormValues>({ defaultValues, resolver: zodResolver(schema), mode: 'onChange' });
  const source = useWatch({ control, name: 'source' });

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} aria-label={t('marketing.mediaLibrary.folderFormLabel')} data-testid="media-folder-form">
      <Stack spacing={2}>
        <RhfTextField control={control} name="name" label={t('marketing.mediaLibrary.folderName')} hint={t('marketing.mediaLibrary.folderNameHint')} disabled={busy} required />
        <RhfTextField control={control} name="source" select label={t('marketing.mediaLibrary.folderSource')} hint={t(FOLDER_SOURCE_HINT[source])} disabled={busy || mode === 'edit'} required>
          {FOLDER_SOURCES.map((option) => (
            <MenuItem key={option} value={option}>
              {t(FOLDER_SOURCE_LABEL[option])}
            </MenuItem>
          ))}
        </RhfTextField>
        {source === 'LIBRARY' ? (
          <RhfTextField control={control} name="storage" select label={t('marketing.mediaLibrary.storage')} hint={t('marketing.mediaLibrary.folderStorageHint')} disabled={busy} required>
            {STORAGE_CHOICES.map((option) => (
              <MenuItem key={option} value={option}>
                {t(STORAGE_LABEL[option])}
              </MenuItem>
            ))}
          </RhfTextField>
        ) : (
          <RhfTextField
            control={control}
            name="drive_url"
            label={t('marketing.mediaLibrary.driveUrl')}
            hint={t(mode === 'add' ? 'marketing.mediaLibrary.driveUrlHint' : 'marketing.mediaLibrary.driveUrlKeepHint')}
            disabled={busy}
            required={mode === 'add'}
          />
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={busy} data-testid="media-folder-cancel">
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="media-folder-save">
            {mode === 'add' ? t('marketing.mediaLibrary.folderCreate') : t('marketing.mediaLibrary.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
