import { useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import ImageIcon from '@mui/icons-material/ImageOutlined';
import VideoFileIcon from '@mui/icons-material/VideoFileOutlined';
import { DuncitButton } from '@duncit/buttons';
import { MediaPickerDialog } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { formatTutorialDuration, videoSourceUrl } from '@duncit/utils';

const FOLDER = '/website/apps';

interface Props {
  kind: 'video' | 'cover';
  value: string;
  /** The video's length in whole seconds, once the browser has read it. */
  durationSec?: number;
  error?: string;
  onChange: (url: string) => void;
  onDuration?: (seconds: number) => void;
}

const COPY = {
  video: {
    title: 'websiteApp.apps.page.promo',
    choose: 'websiteApp.apps.page.choosePromo',
    replace: 'websiteApp.apps.page.replacePromo',
    remove: 'websiteApp.apps.page.removePromo',
  },
  cover: {
    title: 'websiteApp.apps.page.promoThumbnail',
    choose: 'websiteApp.apps.page.chooseThumbnail',
    replace: 'websiteApp.apps.page.replaceThumbnail',
    remove: 'websiteApp.apps.page.removeThumbnail',
  },
} as const;

/** The promo video (device upload, length read off the preview) or its cover picture, through the shared upload dialog. */
export default function PromoVideoField({ kind, value, durationSec = 0, error, onChange, onDuration }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const copy = COPY[kind];
  const video = kind === 'video';
  const hint = video && value && durationSec > 0 ? t('websiteApp.apps.page.promoLength', { vars: { duration: formatTutorialDuration(durationSec) } }) : null;
  const message = error ?? hint ?? (video ? t('websiteApp.apps.page.promoHint') : null);

  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Typography variant="subtitle2" component="span">
        {t(copy.title)}
      </Typography>
      {value && video && (
        <Box
          component="video"
          src={videoSourceUrl(value)}
          muted
          playsInline
          controls
          preload="metadata"
          aria-label={t(copy.title)}
          onLoadedMetadata={(event) => {
            const seconds = Math.round(event.currentTarget.duration);
            if (Number.isFinite(seconds) && seconds > 0) onDuration?.(seconds);
          }}
          sx={{ width: '100%', maxWidth: 320, aspectRatio: '16 / 9', borderRadius: 1, bgcolor: 'common.black' }}
        />
      )}
      {value && !video && (
        <Box component="img" src={value} alt={t(copy.title)} sx={{ width: 200, aspectRatio: '16 / 9', borderRadius: 1, bgcolor: 'action.hover', objectFit: 'cover' }} />
      )}
      <Stack direction="row" spacing={1}>
        <DuncitButton variant="outlined" size="small" startIcon={video ? <VideoFileIcon /> : <ImageIcon />} onClick={() => setOpen(true)}>
          {value ? t(copy.replace) : t(copy.choose)}
        </DuncitButton>
        {value && (
          <DuncitButton variant="text" size="small" color="error" onClick={() => onChange('')}>
            {t(copy.remove)}
          </DuncitButton>
        )}
      </Stack>
      {message && (
        <FormHelperText error={!!error} role={error ? 'alert' : undefined}>
          {message}
        </FormHelperText>
      )}
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPicked={(url) => {
          onChange(url);
          setOpen(false);
        }}
        accept={video ? 'video/*' : 'image/*'}
        deviceOnly={video}
        folder={FOLDER}
        title={t(copy.title)}
      />
    </Stack>
  );
}
