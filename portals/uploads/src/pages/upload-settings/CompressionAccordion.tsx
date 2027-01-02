import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  FormControlLabel,
  FormHelperText,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { DIGITS } from '@duncit/regex';
import type { UploadSettings } from './queries';
import { useTranslation } from '@duncit/shell';

interface Props {
  settings: UploadSettings;
  saving: boolean;
  onSave: (input: Record<string, unknown>) => void;
}

/** A single-thumb slider always reports one number; a range would report two. */
const sliderValue = (value: number | number[]): number => (Array.isArray(value) ? value[0] : value);

/** Accordion 4 — server-side compression: sharp for images, FFmpeg for videos. */
export default function CompressionAccordion({ settings, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [imageOn, setImageOn] = useState(settings.image_compression_enabled);
  const [quality, setQuality] = useState(settings.image_quality);
  const [maxDim, setMaxDim] = useState(String(settings.image_max_dimension));
  const [videoOn, setVideoOn] = useState(settings.video_compression_enabled);
  const [crf, setCrf] = useState(settings.video_crf);
  const [maxHeight, setMaxHeight] = useState(String(settings.video_max_height));

  useEffect(() => {
    setImageOn(settings.image_compression_enabled);
    setQuality(settings.image_quality);
    setMaxDim(String(settings.image_max_dimension));
    setVideoOn(settings.video_compression_enabled);
    setCrf(settings.video_crf);
    setMaxHeight(String(settings.video_max_height));
  }, [settings]);

  const dimInvalid = !DIGITS.test(maxDim) || Number(maxDim) < 320;
  const heightInvalid = !DIGITS.test(maxHeight) || Number(maxHeight) < 240;

  const save = () =>
    onSave({
      image_compression_enabled: imageOn,
      image_quality: quality,
      image_max_dimension: Number(maxDim),
      video_compression_enabled: videoOn,
      video_crf: crf,
      video_max_height: Number(maxHeight),
    });

  return (
    <Accordion>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography sx={{
          fontWeight: 700
        }}>{t('admin.uploads.compressionTitle')}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2.5}>
          <FormControlLabel
            control={<Switch checked={imageOn} onChange={(e) => setImageOn(e.target.checked)} slotProps={{ input: { 'aria-describedby': 'compress-images-hint' } }} />}
            label={t('admin.uploads.compressImages')}
          />
          <FormHelperText id="compress-images-hint">{t('uploads.settings.compressImagesHint')}</FormHelperText>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{
            alignItems: { sm: 'center' }
          }}>
            <Stack sx={{ flex: 1, px: 1 }}>
              <Typography variant="caption" sx={{
                color: "text.secondary"
              }}>
                {t('uploads.settings.imageQualityValue', { vars: { quality } })}
              </Typography>
              <Slider
                size="small"
                min={1}
                max={100}
                value={quality}
                disabled={!imageOn}
                onChange={(_e, value) => setQuality(sliderValue(value))}
                aria-label={t('admin.uploads.imageQuality')}
              />
              <FormHelperText>{t('uploads.settings.imageQualityHint')}</FormHelperText>
            </Stack>
            <TextField
              label={t('admin.uploads.maxImageDimension')}
              size="small"
              value={maxDim}
              disabled={!imageOn}
              onChange={(e) => setMaxDim(e.target.value)}
              error={dimInvalid}
              helperText={dimInvalid ? t('uploads.settings.dimensionMin') : t('uploads.settings.dimensionHint')}
            />
          </Stack>
          <FormControlLabel
            control={<Switch checked={videoOn} onChange={(e) => setVideoOn(e.target.checked)} slotProps={{ input: { 'aria-describedby': 'compress-videos-hint' } }} />}
            label={t('admin.uploads.compressVideos')}
          />
          <FormHelperText id="compress-videos-hint">{t('uploads.settings.compressVideosHint')}</FormHelperText>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{
            alignItems: { sm: 'center' }
          }}>
            <Stack sx={{ flex: 1, px: 1 }}>
              <Typography variant="caption" sx={{
                color: "text.secondary"
              }}>
                {t('uploads.settings.videoCrfValue', { vars: { crf } })}
              </Typography>
              <Slider
                size="small"
                min={18}
                max={40}
                value={crf}
                disabled={!videoOn}
                onChange={(_e, value) => setCrf(sliderValue(value))}
                aria-label={t('admin.uploads.videoCrf')}
              />
            </Stack>
            <TextField
              label={t('admin.uploads.maxVideoHeight')}
              size="small"
              value={maxHeight}
              disabled={!videoOn}
              onChange={(e) => setMaxHeight(e.target.value)}
              error={heightInvalid}
              helperText={heightInvalid ? t('uploads.settings.heightMin') : t('uploads.settings.heightHint')}
            />
          </Stack>
          <DuncitButton
            variant="contained"
            sx={{ alignSelf: 'flex-start' }}
            disabled={saving || dimInvalid || heightInvalid}
            onClick={save}
          >
            {t('uploads.settings.saveCompression')}
          </DuncitButton>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
