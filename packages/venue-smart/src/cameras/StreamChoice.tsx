import { useEffect, useRef } from 'react';
import { useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { MenuItem, Stack, TextField } from '@mui/material';
import type { VenueCameraKind } from '@duncit/gql-types';
import { venueCameraChannels } from '@duncit/forms/schemas';
import {
  VENUE_STREAM_PATHS,
  VENUE_STREAM_QUALITIES,
  venueStreamForm,
  venueStreamPath,
} from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { AddCameraValues } from './forms/add-camera/add-camera.types';

const FILL = { shouldValidate: true, shouldDirty: true } as const;

interface Props {
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  kind: VenueCameraKind;
}

/**
 * The camera's maker and "Main or Sub", instead of a stream path typed by
 * hand: picking one fills the path field below. Both are read back from that
 * path, so a typed or saved path shows as what it is, and an unknown one as
 * Other. A recorder's path follows the (first) channel typed.
 */
export default function StreamChoice({ control, setValue, kind }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const [path, channel] = useWatch({ control, name: ['path', 'channel'] });
  const recorder = kind === 'NVR_CHANNEL';
  const { brands, known, channel: first, moved } = venueStreamForm(path, recorder, venueCameraChannels(channel));
  const lastFirst = useRef(first);
  useEffect(() => {
    if (lastFirst.current === first) return;
    lastFirst.current = first;
    if (moved) setValue('path', moved, FILL);
  }, [first, moved, setValue]);

  const pick = (next: string) => () => setValue('path', next, FILL);
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} data-testid="camera-stream">
      <TextField select fullWidth label={t('venueSmartCameras.cameras.form.brand')} value={known?.brand ?? 'OTHER'} data-testid="camera-brand">
        {brands.map((brand) => (
          <MenuItem key={brand} value={brand} onClick={pick(venueStreamPath(brand, known?.quality ?? 'SUB', first))}>
            {t(VENUE_STREAM_PATHS[brand].labelKey)}
          </MenuItem>
        ))}
        <MenuItem value="OTHER" onClick={pick('')}>
          {t('venueSmartCameras.cameras.form.brandOther')}
        </MenuItem>
      </TextField>
      {known ? (
        <TextField select fullWidth label={t('venueSmartCameras.cameras.form.stream')} value={known.quality} helperText={t('venueSmartCameras.cameras.form.streamHint')} data-testid="camera-quality">
          {VENUE_STREAM_QUALITIES.map(({ quality, labelKey }) => (
            <MenuItem key={quality} value={quality} onClick={pick(venueStreamPath(known.brand, quality, first))}>
              {t(labelKey)}
            </MenuItem>
          ))}
        </TextField>
      ) : null}
    </Stack>
  );
}
