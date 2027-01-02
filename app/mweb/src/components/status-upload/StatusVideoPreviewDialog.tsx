import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Slider,
  Stack,
  Typography,
} from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FileDetails } from '@duncit/media-picker';
import type { MediaDimensions, VideoTrim } from '@duncit/media-picker';
import { useTranslation } from '../../i18n/useTranslation';

/** Story videos are short clips — capped at 15s (Bug 3). */
export const MAX_STORY_VIDEO_SECONDS = 15;

const fmt = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

interface Props {
  file: File | null;
  onCancel: () => void;
  /** `trim` is null when the clip already fits the 15s cap. */
  onConfirm: (trim: VideoTrim | null) => void;
}

/**
 * Preview a picked story video before posting. Clips over the 15s cap get a
 * trim slider: the user slides the 15s window's start point (the server cuts
 * the video during the FFmpeg pass) — only then can they post.
 */
export default function StatusVideoPreviewDialog({ file, onCancel, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [dims, setDims] = useState<MediaDimensions | null>(null);
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    setDuration(0);
    setStart(0);
    setDims(null);
  }, [file]);

  const onLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    setDuration(video.duration || 0);
    setDims({ width: video.videoWidth, height: video.videoHeight, duration: video.duration || 0 });
  };

  const needsTrim = duration > MAX_STORY_VIDEO_SECONDS;
  const maxStart = Math.max(0, duration - MAX_STORY_VIDEO_SECONDS);
  const windowEnd = Math.min(duration, start + MAX_STORY_VIDEO_SECONDS);

  const handleSeek = (value: number) => {
    setStart(value);
    const video = videoRef.current;
    if (video) video.currentTime = value;
  };
  const confirm = () =>
    onConfirm(needsTrim ? { start, duration: MAX_STORY_VIDEO_SECONDS } : null);

  return (
    <Dialog data-testid="story-video-sheet" open={!!file} onClose={onCancel} fullWidth maxWidth="xs" aria-labelledby="story-video-title">
      <DialogTitle id="story-video-title" sx={{ fontWeight: 600 }}>{t('mweb.common.previewYourVideoStory')}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {url && (
            // eslint-disable-next-line jsx-a11y/media-has-caption -- user-uploaded media; no caption track exists in the data model
            <Box
              data-testid="story-video-preview"
              component="video"
              ref={videoRef}
              src={url}
              controls
              playsInline
              onLoadedMetadata={onLoadedMetadata}
              sx={{ width: '100%', maxHeight: '48vh', borderRadius: `${radii.xs}px`, bgcolor: 'common.black' }}
            />
          )}
          {file && <FileDetails file={file} dims={dims} />}
          {needsTrim && (
            <>
              <Alert severity="info">
                Videos can be up to {MAX_STORY_VIDEO_SECONDS} seconds long. Slide to pick the{' '}
                {MAX_STORY_VIDEO_SECONDS}s you want to post.
              </Alert>
              <Slider
                data-testid="story-trim-slider"
                aria-label={t('mweb.statusUpload.trimStart')}
                value={start}
                min={0}
                max={maxStart}
                step={0.5}
                onChange={(_e, value) => handleSeek(value as number)}
                valueLabelDisplay="auto"
                valueLabelFormat={fmt}
              />
              <Typography
                data-testid="story-trim-window"
                variant="caption"
                sx={{
                  color: "text.secondary",
                  fontWeight: 600
                }}>
                Posting {fmt(start)} – {fmt(windowEnd)} of {fmt(duration)}
              </Typography>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton data-testid="story-video-cancel" onClick={onCancel}>
          {t('mweb.common.cancel')}
        </DuncitButton>
        <DuncitButton data-testid="story-video-post" variant="contained" onClick={confirm} sx={{ fontWeight: 600 }}>
          {needsTrim ? 'Trim & Post' : 'Post story'}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
