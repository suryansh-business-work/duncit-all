import { Controller, type Control } from 'react-hook-form';
import { Autocomplete, Stack, TextField, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { portalMenuItems } from '../portalMenuItems';
import { LEARNING_VIDEO_LIMITS, type VideoFormOutput, type VideoFormValues } from './video.types';

interface Props {
  control: Control<VideoFormValues, unknown, VideoFormOutput>;
  /** The playlists already in the chosen console, to pick from. */
  playlists: readonly string[];
}

/** Where the video lives: its console, its playlist (picked or typed) and its place in it. */
export default function FilingFields({ control, playlists }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Typography variant="overline" component="h3">
        {t('learning.uploads.sectionFiling')}
      </Typography>
      <RhfTextField control={control} name="portal" id="video-portal" label={t('learning.uploads.fieldPortal')} select required>
        {portalMenuItems(t)}
      </RhfTextField>
      <Controller
        control={control}
        name="playlist"
        render={({ field, fieldState }) => (
          <Autocomplete
            freeSolo
            options={playlists}
            inputValue={field.value ?? ''}
            onInputChange={(_event, value) => field.onChange(value)}
            renderInput={(params) => (
              <TextField
                {...params}
                id="video-playlist"
                label={t('learning.uploads.fieldPlaylist')}
                onBlur={field.onBlur}
                error={Boolean(fieldState.error)}
                helperText={fieldState.error?.message ?? t('learning.uploads.playlistHint')}
              />
            )}
          />
        )}
      />
      <RhfTextField
        control={control}
        name="sort_order"
        id="video-order"
        type="number"
        label={t('learning.uploads.fieldOrder')}
        hint={t('learning.uploads.orderHint')}
        slotProps={{ htmlInput: { min: 0, max: LEARNING_VIDEO_LIMITS.sortOrderMax, step: 1 } }}
      />
    </Stack>
  );
}
