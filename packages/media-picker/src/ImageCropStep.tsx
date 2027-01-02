import { useCallback, useState } from 'react';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from './i18n/useTranslation';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { Box, Chip, MenuItem, Slider, Stack, TextField, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { croppablePresets, presetAspect } from './cropUtils';
import type { CropRect, UploadCropPreset } from './types';

interface Props {
  previewUrl: string;
  presets: UploadCropPreset[];
  /** Selected preset key — NO_CROP (or any 0×0 preset) hides the cropper. */
  selectedKey: string;
  /** The caller fixed the preset: no menu while that preset can crop. */
  locked?: boolean;
  /** Preset whose aspect best matches the source image (suggested chip). */
  suggestedKey: string | null;
  onSelectKey: (key: string) => void;
  onCropComplete: (rect: CropRect | null) => void;
}

/**
 * Image crop step (react-easy-crop) driven by the admin-managed crop presets:
 * No Crop (default) shows the plain preview; any resolution preset locks the
 * cropper to its aspect and reports the source-pixel rect for the server-side
 * sharp crop. The suggested preset (closest aspect) is called out on its chip.
 */
export default function ImageCropStep({
  previewUrl,
  presets,
  selectedKey,
  locked = false,
  suggestedKey,
  onSelectKey,
  onCropComplete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const active = croppablePresets(presets).find((p) => p.key === selectedKey);
  const options = presets.filter((p) => p.enabled);

  const handleComplete = useCallback(
    (_area: Area, areaPixels: Area) => {
      onCropComplete({
        x: areaPixels.x,
        y: areaPixels.y,
        width: areaPixels.width,
        height: areaPixels.height,
      });
    },
    [onCropComplete],
  );

  const selectPreset = (key: string) => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    onSelectKey(key);
    const croppable = croppablePresets(presets).some((p) => p.key === key);
    if (!croppable) onCropComplete(null);
  };

  return (
    <Stack
      spacing={1.5}
      sx={{
        alignItems: "center",
        width: '100%',
        maxWidth: 480
      }}>
      {!(locked && active) && (
      <TextField
        select
        fullWidth
        size="small"
        label={t('media.crop.title')}
        value={selectedKey}
        onChange={(e) => selectPreset(e.target.value)}
      >
        {options.map((preset) => (
          <MenuItem key={preset.key} value={preset.key}>
            <Stack direction="row" spacing={1} sx={{
              alignItems: "center"
            }}>
              <span>{preset.label}</span>
              {preset.key === suggestedKey && (
                <Chip
                  icon={<AutoAwesomeIcon />}
                  label={t('media.crop.suggested')}
                  size="small"
                  color="primary"
                  variant="outlined"
                />
              )}
            </Stack>
          </MenuItem>
        ))}
      </TextField>
      )}

      {active ? (
        <>
          <Box sx={{ position: 'relative', width: '100%', height: 300, bgcolor: 'common.black', borderRadius: `${radii.xs}px`, overflow: 'hidden' }}>
            <Cropper
              image={previewUrl}
              crop={crop}
              zoom={zoom}
              aspect={presetAspect(active)}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={handleComplete}
            />
          </Box>
          <Stack
            direction="row"
            spacing={1.5}
            sx={{
              alignItems: "center",
              width: '100%'
            }}>
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              Zoom
            </Typography>
            <Slider
              size="small"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(_e, value) => setZoom(value as number)}
              aria-label={t('media.crop.zoom')}
            />
          </Stack>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            Output {active.width}×{active.height}px — drag to position, pinch or slide to zoom.
          </Typography>
        </>
      ) : (
        <Box sx={{ width: '100%', borderRadius: `${radii.xs}px`, overflow: 'hidden', bgcolor: 'action.hover' }}>
          <img
            src={previewUrl}
            alt="preview"
            style={{ width: '100%', display: 'block', maxHeight: 300, objectFit: 'contain' }}
          />
        </Box>
      )}
    </Stack>
  );
}
