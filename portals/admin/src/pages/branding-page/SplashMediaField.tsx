import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import MediaPickerField from '../../components/MediaPickerField';
import { useTranslation } from '@duncit/shell';

interface Props {
  heading: string;
  /** What the picker is called for each kind of media. */
  labels: { image: string; video: string };
  hints: { image: string; video: string };
  url: string;
  type: string;
  folder: string;
  /** The preview's width over its height, so it is cropped the way the app crops it. */
  previewRatio: number;
  onUrl: (url: string) => void;
  onType: (type: string) => void;
}

const PREVIEW_HEIGHT = 234;

/** One boot splash: image or video, its picker with the size to upload, and a live video preview. */
export default function SplashMediaField({
  heading,
  labels,
  hints,
  url,
  type,
  folder,
  previewRatio,
  onUrl,
  onType,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const splashType = type || 'IMAGE';
  const isVideo = splashType === 'VIDEO';
  const kind = isVideo ? 'video' : 'image';

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Typography variant="subtitle2">{heading}</Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          aria-label={heading}
          value={splashType}
          onChange={(_e, next) => {
            if (next) onType(next);
          }}
        >
          <ToggleButton value="IMAGE">{t('admin.branding.assetImage')}</ToggleButton>
          <ToggleButton value="VIDEO">{t('admin.branding.assetVideo')}</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <MediaPickerField
        label={labels[kind]}
        value={url}
        onChange={onUrl}
        folder={folder}
        accept={`${kind}/*`}
        showPreview={!isVideo}
        helperText={hints[kind]}
      />
      {isVideo && url && (
        <Box
          component="video"
          src={url}
          muted
          loop
          autoPlay
          playsInline
          // A looping preview needs a way to pause it (WCAG 2.2.2).
          controls
          sx={{
            width: PREVIEW_HEIGHT * previewRatio,
            height: PREVIEW_HEIGHT,
            objectFit: 'cover',
            borderRadius: 1.5,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'action.hover',
          }}
        />
      )}
    </Stack>
  );
}
