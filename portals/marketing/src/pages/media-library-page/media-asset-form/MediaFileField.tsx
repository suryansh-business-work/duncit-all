import { useRef, useState, type ChangeEvent } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { InputAdornment, LinearProgress, Stack, TextField, Tooltip } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { DuncitIconButton } from '@duncit/buttons';
import { useImagekitDirectUpload } from '@duncit/media-picker';
import { parseApiError } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import type { MediaAssetFormValues } from './media-asset.types';

interface Props {
  control: Control<MediaAssetFormValues>;
  /** What the device picker offers: video/* or audio/*. */
  accept: string;
  /** Where the upload lands; its folder decides ImageKit or the VPS. */
  folder: string;
  disabled: boolean;
}

/**
 * A video or sound file: paste a public https link or a Google Drive file
 * link, or upload one from the device with its real progress. The picture
 * picker has no sound files, so these kinds get this field instead.
 */
export default function MediaFileField({ control, accept, folder, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const { upload } = useImagekitDirectUpload();
  const input = useRef<HTMLInputElement | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState('');

  return (
    <Controller
      control={control}
      name="url"
      render={({ field, fieldState }) => {
        const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          // The input keeps its value, so re-choosing the SAME file would fire no change event.
          event.target.value = '';
          if (!file) return;
          setFailed('');
          setProgress(0);
          try {
            field.onChange(await upload(file, folder, setProgress, 'PORTALS'));
          } catch (error) {
            setFailed(parseApiError(error, t('marketing.mediaLibrary.uploadFailed')));
          } finally {
            setProgress(null);
          }
        };
        const uploading = progress !== null;
        return (
          <Stack spacing={0.5}>
            <input ref={input} type="file" accept={accept} hidden onChange={(event) => fireAndForget(onPick(event), logs.portal.marketing, 'media-library', 'MediaFileField')} data-testid="media-file-input" />
            <TextField
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              inputRef={field.ref}
              label={t('marketing.mediaLibrary.file')}
              required
              disabled={disabled || uploading}
              error={!!fieldState.error || !!failed}
              helperText={failed || fieldState.error?.message || t('marketing.mediaLibrary.fileHint')}
              slotProps={{
                htmlInput: { 'data-testid': 'media-file-url' },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title={t('marketing.mediaLibrary.uploadFile')}>
                        <span>
                          <DuncitIconButton aria-label={t('marketing.mediaLibrary.uploadFile')} disabled={disabled || uploading} onClick={() => input.current?.click()} data-testid="media-file-upload">
                            <CloudUploadIcon />
                          </DuncitIconButton>
                        </span>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />
            {uploading && <LinearProgress variant="determinate" value={progress} aria-label={t('marketing.mediaLibrary.uploading', { vars: { percent: String(progress) } })} />}
          </Stack>
        );
      }}
    />
  );
}
