import { useId, useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import VideoFileIcon from '@mui/icons-material/VideoFileOutlined';
import { DuncitButton } from '@duncit/buttons';
import { MediaPickerDialog, type VideoRules } from '@duncit/media-picker';
import { formatTutorialDuration, videoSourceUrl } from '@duncit/utils';
import { useTutorialTranslation as useTranslation } from '../i18n';
import type { TutorialSettings } from '@duncit/gql-types';
import VideoRulesLine from './VideoRulesLine';

interface Props {
  value: string;
  /** Its own words when it is not the main video: the same recording in another language. */
  words?: { title: string; choose: string; replace: string; remove: string; hint: string; onRemove: () => void };
  durationSec: number;
  error?: string;
  onUploaded: (url: string) => void;
  /** The length the browser read off the video, in whole seconds. */
  onDuration: (seconds: number) => void;
  /** Learnings › Settings, stated under the main video, and its limits in the upload dialog's shape. */
  settings?: TutorialSettings | null;
  videoRules?: VideoRules;
  /** Where Learnings › Settings is, in a console that has it. */
  settingsHref?: string;
}

/** Pick a tutorial video through the shared upload dialog, which applies the
 * admin's video cap and the Learnings limits, and streams the file with byte
 * progress to the store Support chose. The preview's metadata fills the
 * tutorial's length. Device only: a how-to is a recording of the app, never a
 * stock clip. */
export default function TutorialVideoField({
  value,
  words,
  durationSec,
  error,
  onUploaded,
  onDuration,
  settings = null,
  videoRules,
  settingsHref,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const helperId = useId();
  const [open, setOpen] = useState(false);

  const hint = value && durationSec > 0
    ? t('support.tutorials.uploadedDuration', { vars: { duration: formatTutorialDuration(durationSec) } })
    : (words?.hint ?? t('support.tutorials.videoHint'));
  const title = words?.title ?? t('support.tutorials.fieldVideo');
  const pick = value ? (words?.replace ?? t('support.tutorials.replaceVideo')) : (words?.choose ?? t('support.tutorials.chooseVideo'));

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="span">
        {title}
      </Typography>
      {value && (
        <Box
          component="video"
          src={videoSourceUrl(value)}
          muted
          playsInline
          controls
          preload="metadata"
          aria-label={title}
          onLoadedMetadata={(event) => {
            const seconds = Math.round(event.currentTarget.duration);
            if (Number.isFinite(seconds) && seconds > 0) onDuration(seconds);
          }}
          sx={{ width: '100%', maxWidth: 220, aspectRatio: '9 / 16', borderRadius: 1, bgcolor: 'grey.900', objectFit: 'contain' }}
        />
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton
          variant="outlined"
          startIcon={<VideoFileIcon />}
          aria-describedby={helperId}
          onClick={() => setOpen(true)}
        >
          {pick}
        </DuncitButton>
        {value && words && (
          <DuncitButton color="error" onClick={words.onRemove}>
            {words.remove}
          </DuncitButton>
        )}
      </Stack>
      <FormHelperText id={helperId} error={!!error} role={error ? 'alert' : undefined}>
        {error ?? hint}
      </FormHelperText>
      <VideoRulesLine settings={settings} settingsHref={settingsHref} />
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPicked={(url) => {
          onUploaded(url);
          setOpen(false);
        }}
        accept="video/*"
        deviceOnly
        videoRules={videoRules}
        folder="/support/tutorials"
        title={title}
      />
    </Stack>
  );
}
