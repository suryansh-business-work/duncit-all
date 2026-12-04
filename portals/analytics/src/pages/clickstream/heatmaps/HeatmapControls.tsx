import type { RefObject } from 'react';
import { Box, MenuItem, Slider, Stack, TextField, Typography } from '@mui/material';
import ImageIcon from '@mui/icons-material/Image';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { downloadBlob } from '@duncit/utils';
import { fileStamp } from '../common/format';
import { HEATMAP_KINDS, HEATMAP_KIND_LABEL, type HeatmapKind } from '../common/labels';

interface Props {
  kind: HeatmapKind | '';
  onKind: (kind: HeatmapKind | '') => void;
  intensity: number;
  onIntensity: (value: number) => void;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  fileName: string;
}

/** Saves what the canvas shows as a PNG. A screenshot from another origin without CORS cannot be saved, and says so. */
export function exportCanvas(canvas: HTMLCanvasElement | null, fileName: string, failure: string): void {
  if (!canvas) return;
  try {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${fileName}-${fileStamp()}.png`);
      else notifyError(failure);
    }, 'image/png');
  } catch {
    notifyError(failure);
  }
}

/** Which touches to show, how strongly, and the PNG download. */
export default function HeatmapControls({ kind, onKind, intensity, onIntensity, canvasRef, fileName }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
      <TextField
        select
        size="small"
        label={t('analytics.clickstream.heatmaps.kind')}
        value={kind}
        onChange={(event) => onKind(event.target.value as HeatmapKind | '')}
        sx={{ minWidth: 180 }}
        slotProps={{ htmlInput: { 'data-testid': 'clickstream-heatmap-kind' } }}
      >
        <MenuItem value="">{t('analytics.clickstream.heatmaps.kindAll')}</MenuItem>
        {HEATMAP_KINDS.map((one) => (
          <MenuItem key={one} value={one}>
            {t(HEATMAP_KIND_LABEL[one])}
          </MenuItem>
        ))}
      </TextField>
      <Box sx={{ minWidth: 200 }}>
        <Typography variant="caption" id="clickstream-heatmap-intensity">
          {t('analytics.clickstream.heatmaps.intensity')}
        </Typography>
        <Slider
          size="small"
          min={0.5}
          max={4}
          step={0.5}
          value={intensity}
          onChange={(_event, value) => onIntensity(Array.isArray(value) ? value[0] : value)}
          aria-labelledby="clickstream-heatmap-intensity"
          valueLabelDisplay="auto"
        />
      </Box>
      <DuncitButton
        size="small"
        variant="outlined"
        startIcon={<ImageIcon />}
        onClick={() => exportCanvas(canvasRef.current, fileName, t('analytics.clickstream.heatmaps.exportFailed'))}
        data-testid="clickstream-heatmap-export"
      >
        {t('analytics.clickstream.heatmaps.exportPng')}
      </DuncitButton>
    </Stack>
  );
}
