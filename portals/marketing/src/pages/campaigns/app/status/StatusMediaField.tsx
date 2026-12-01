import { useState } from 'react';
import { useController, type Control, type UseFormSetValue } from 'react-hook-form';
import { FormHelperText, Stack, Typography } from '@mui/material';
import PermMediaIcon from '@mui/icons-material/PermMedia';
import { DuncitButton } from '@duncit/buttons';
import { describeAttachment, MB, useUploadCaps } from '@duncit/media-picker';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerDialog from '../../../../components/MediaPickerDialog';
import { mediaTypeLabel } from '../app-copy';
import type { StatusCampaignValues } from './status-campaign-form/status-campaign.types';

interface Props {
  control: Control<StatusCampaignValues>;
  setValue: UseFormSetValue<StatusCampaignValues>;
}

const inMb = (bytes: number): number => Math.round(bytes / MB);

/** The slide's picture or video, picked as a status of its own is. What it is is read off the file, so the two cannot disagree. */
export default function StatusMediaField({ control, setValue }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { maxImageBytes, maxVideoBytes } = useUploadCaps('PORTALS');
  const { field, fieldState } = useController({ control, name: 'media_url' });
  const picked = describeAttachment(field.value);

  const pick = (url: string) => {
    setValue('media_type', describeAttachment(url).kind === 'video' ? 'VIDEO' : 'IMAGE', { shouldDirty: true });
    setValue('media_url', url, { shouldDirty: true, shouldValidate: true });
    setOpen(false);
  };

  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.status.media')}
      </Typography>
      <DuncitButton ref={field.ref} variant="outlined" startIcon={<PermMediaIcon />} onClick={() => setOpen(true)}>
        {field.value ? t('marketing.status.replaceMedia') : t('marketing.status.chooseMedia')}
      </DuncitButton>
      {field.value && (
        <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-all' }} data-testid="status-media-name">
          {`${mediaTypeLabel(t, picked.kind === 'video' ? 'VIDEO' : 'IMAGE')} · ${picked.name}`}
        </Typography>
      )}
      {fieldState.error ? (
        <FormHelperText error role="alert">
          {fieldState.error.message}
        </FormHelperText>
      ) : (
        <FormHelperText>{t('marketing.status.mediaHint', { vars: { image: inMb(maxImageBytes), video: inMb(maxVideoBytes) } })}</FormHelperText>
      )}
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPicked={pick}
        folder="/official-status"
        surface="PORTALS"
        orientation="portrait"
        title={t('marketing.status.mediaPickerTitle')}
      />
    </Stack>
  );
}
