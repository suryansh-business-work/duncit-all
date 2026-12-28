import { useState } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Avatar, Stack, Typography } from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { VenueSpaceValues } from '@duncit/forms/schemas';
import { MediaPickerDialog, type UploadSurface } from '@duncit/media-picker';

interface Props {
  control: Control<VenueSpaceValues>;
  surface: UploadSurface;
}

/** One photo of the space, from the device: a stock picture would show hosts a place that is not there. */
export default function SpacePhotoField({ control, surface }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  return (
    <Controller
      control={control}
      name="photo_url"
      render={({ field }) => (
        <Stack spacing={1} role="group" aria-label={t('partners.venueSpaces.photo')}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {t('partners.venueSpaces.photo')}
          </Typography>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Avatar variant="rounded" src={field.value || undefined} alt="" sx={{ width: 72, height: 72 }}>
              <AddPhotoAlternateOutlinedIcon />
            </Avatar>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <DuncitButton size="small" variant="outlined" onClick={() => setPicking(true)} data-testid="space-photo-pick">
                {field.value ? t('partners.venueSpaces.photoChange') : t('partners.venueSpaces.photoAdd')}
              </DuncitButton>
              {field.value && (
                <DuncitButton size="small" color="error" onClick={() => field.onChange('')} data-testid="space-photo-remove">
                  {t('partners.venueSpaces.photoRemove')}
                </DuncitButton>
              )}
            </Stack>
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.venueSpaces.photoHint')}
          </Typography>
          <MediaPickerDialog
            open={picking}
            onClose={() => setPicking(false)}
            onPicked={(url: string) => field.onChange(url)}
            accept="image/*"
            deviceOnly
            folder="/venues/spaces"
            surface={surface}
            title={t('partners.venueSpaces.photo')}
          />
        </Stack>
      )}
    />
  );
}
