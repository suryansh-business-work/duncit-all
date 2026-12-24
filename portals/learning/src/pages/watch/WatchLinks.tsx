import { InputAdornment, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CopyButton } from '@duncit/ui';

export interface WatchLinksProps {
  videoUrl: string;
  /** Null when the video is filed in no playlist. */
  playlistUrl: string | null;
}

function LinkField({ id, label, value, copyLabel }: Readonly<{ id: string; label: string; value: string; copyLabel: string }>) {
  const { t } = useTranslation();
  return (
    <TextField
      id={id}
      label={label}
      value={value}
      size="small"
      fullWidth
      slotProps={{
        input: {
          readOnly: true,
          endAdornment: (
            <InputAdornment position="end">
              <CopyButton text={value} label={copyLabel} doneMessage={t('learning.copy.done')} failedMessage={t('learning.copy.failed')} />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

/** The addresses to hand someone: this video and its playlist, each read-only with a copy button. */
export default function WatchLinks({ videoUrl, playlistUrl }: Readonly<WatchLinksProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
      <LinkField id="watch-video-url" label={t('learning.watch.videoUrl')} value={videoUrl} copyLabel={t('learning.watch.copyVideoUrl')} />
      {playlistUrl && <LinkField id="watch-playlist-url" label={t('learning.watch.playlistUrl')} value={playlistUrl} copyLabel={t('learning.watch.copyPlaylistUrl')} />}
    </Stack>
  );
}
