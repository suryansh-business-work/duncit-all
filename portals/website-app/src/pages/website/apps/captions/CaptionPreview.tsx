import { useState } from 'react';
import { Box, Typography, alpha } from '@mui/material';
import { tokens } from '@duncit/theme';
import { useTranslation } from '@duncit/shell';
import { activeCue, cuesToVtt, videoSourceUrl, type CaptionCue } from '@duncit/utils';

interface Props {
  videoUrl: string;
  /** The lines as they are in the editor, saved or not. */
  cues: readonly CaptionCue[];
}

/** The video with the editor's lines over it, so a timing can be checked before saving. */
export default function CaptionPreview({ videoUrl, cues }: Readonly<Props>) {
  const { t } = useTranslation();
  const [ms, setMs] = useState(0);
  const cue = activeCue(cues, ms);
  // The same lines as a real text track, so the browser's own captions menu and
  // assistive tech can read them too. Off by default: the overlay below shows them.
  const track = `data:text/vtt;charset=utf-8,${encodeURIComponent(cuesToVtt(cues))}`;

  return (
    <Box sx={{ position: 'relative', width: '100%', maxWidth: 360 }}>
      <Box
        component="video"
        src={videoSourceUrl(videoUrl)}
        controls
        playsInline
        preload="metadata"
        aria-label={t('websiteApp.apps.captions.preview')}
        onTimeUpdate={(event) => setMs(Math.round(event.currentTarget.currentTime * 1000))}
        sx={{ width: '100%', borderRadius: 1, bgcolor: 'common.black', display: 'block' }}
      >
        <track kind="captions" src={track} label={t('websiteApp.apps.captions.preview')} />
      </Box>
      {cue && (
        <Typography
          component="p"
          variant="body2"
          aria-live="polite"
          data-testid="caption-preview-line"
          sx={(theme) => ({
            position: 'absolute',
            left: theme.spacing(1),
            right: theme.spacing(1),
            // Clear of the browser's own controls along the bottom edge.
            bottom: theme.spacing(7),
            textAlign: 'center',
            color: 'common.white',
            bgcolor: alpha(theme.palette.common.black, tokens.shadow.scrim.dark),
            borderRadius: 1,
            px: 1,
            py: 0.5,
            whiteSpace: 'pre-line',
          })}
        >
          {cue.text}
        </Typography>
      )}
    </Box>
  );
}
