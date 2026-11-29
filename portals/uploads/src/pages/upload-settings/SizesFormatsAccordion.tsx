import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Autocomplete,
  Chip,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { DIGITS } from '@duncit/regex';
import type { UploadSettings } from './queries';
import { useTranslation } from '@duncit/shell';

const IMAGE_FORMAT_OPTIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic'];
const VIDEO_FORMAT_OPTIONS = ['mp4', 'mov', 'webm', 'm4v', '3gp'];

interface Props {
  settings: UploadSettings;
  saving: boolean;
  onSave: (input: Record<string, unknown>) => void;
}

/** Accordion 1+3 — maximum upload sizes and the accepted image/video formats. */
export default function SizesFormatsAccordion({ settings, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [imageMb, setImageMb] = useState(String(settings.max_image_mb));
  const [videoMb, setVideoMb] = useState(String(settings.max_video_mb));
  const [imageFormats, setImageFormats] = useState<string[]>(settings.allowed_image_formats);
  const [videoFormats, setVideoFormats] = useState<string[]>(settings.allowed_video_formats);

  useEffect(() => {
    setImageMb(String(settings.max_image_mb));
    setVideoMb(String(settings.max_video_mb));
    setImageFormats(settings.allowed_image_formats);
    setVideoFormats(settings.allowed_video_formats);
  }, [settings]);

  const imageInvalid = !DIGITS.test(imageMb) || Number(imageMb) < 1;
  const videoInvalid = !DIGITS.test(videoMb) || Number(videoMb) < 1;

  const save = () =>
    onSave({
      max_image_mb: Number(imageMb),
      max_video_mb: Number(videoMb),
      allowed_image_formats: imageFormats,
      allowed_video_formats: videoFormats,
    });

  return (
    <Accordion defaultExpanded>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography sx={{
          fontWeight: 700
        }}>{t('admin.uploads.sizesTitle')}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label={t('admin.uploads.maxImageSize')}
              size="small"
              fullWidth
              value={imageMb}
              onChange={(e) => setImageMb(e.target.value)}
              error={imageInvalid}
              helperText={imageInvalid ? t('uploads.settings.wholeNumber') : t('uploads.settings.imageSizeHint')}
              data-testid="upload-settings-max-image"
            />
            <TextField
              label={t('admin.uploads.maxVideoSize')}
              size="small"
              fullWidth
              value={videoMb}
              onChange={(e) => setVideoMb(e.target.value)}
              error={videoInvalid}
              helperText={videoInvalid ? t('uploads.settings.wholeNumber') : t('uploads.settings.videoSizeHint')}
              data-testid="upload-settings-max-video"
            />
          </Stack>
          <Autocomplete
            multiple
            freeSolo
            size="small"
            options={IMAGE_FORMAT_OPTIONS}
            value={imageFormats}
            onChange={(_e, value) => setImageFormats(value.map((v) => v.toLowerCase()))}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => (
                <Chip label={option} size="small" {...getItemProps({ index })} key={option} />
              ))
            }
            renderInput={(params) => (
              <TextField {...params} label={t('admin.uploads.imageFormats')} helperText={t('admin.uploads.imageFormatsHint')} />
            )}
          />
          <Autocomplete
            multiple
            freeSolo
            size="small"
            options={VIDEO_FORMAT_OPTIONS}
            value={videoFormats}
            onChange={(_e, value) => setVideoFormats(value.map((v) => v.toLowerCase()))}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => (
                <Chip label={option} size="small" {...getItemProps({ index })} key={option} />
              ))
            }
            renderInput={(params) => (
              <TextField {...params} label={t('admin.uploads.videoFormats')} helperText={t('admin.uploads.videoFormatsHint')} />
            )}
          />
          <DuncitButton
            variant="contained"
            sx={{ alignSelf: 'flex-start' }}
            disabled={saving || imageInvalid || videoInvalid || !imageFormats.length || !videoFormats.length}
            onClick={save}
            data-testid="upload-settings-save-sizes"
          >
            {t('uploads.settings.saveSizes')}
          </DuncitButton>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
