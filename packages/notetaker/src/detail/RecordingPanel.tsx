import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n';
import { OPEN_NOTETAKER_RECORDING } from '../operations';
import { useRun } from '../run';

interface RecordingLink {
  openNotetakerRecording: { url: string };
}

/**
 * Listen to the meeting or keep a copy. Each press asks the server for a signed
 * link, which it writes on the meeting's activity, so nothing is fetched until
 * someone asks.
 */
export default function RecordingPanel({ meetingId }: Readonly<{ meetingId: string }>) {
  const { t } = useTranslation();
  const run = useRun();
  const [open, { loading }] = useMutation<RecordingLink>(OPEN_NOTETAKER_RECORDING);
  const [source, setSource] = useState('');

  const linkFor = async (download: boolean) => {
    const result = await run(() => open({ variables: { id: meetingId, download } }));
    return result?.data?.openNotetakerRecording.url ?? '';
  };
  const play = async () => setSource(await linkFor(false));
  const download = async () => {
    const url = await linkFor(true);
    // An attachment: the browser saves it and the page stays.
    if (url) window.location.assign(url);
  };

  return (
    <Box data-testid="notetaker-recording">
      <Typography variant="subtitle2" component="h2" sx={{ mb: 1 }}>
        {t('notetaker.recording.title')}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        <DuncitButton variant="outlined" startIcon={<PlayArrowIcon />} disabled={loading} onClick={play}>
          {t('notetaker.recording.play')}
        </DuncitButton>
        <DuncitButton variant="outlined" startIcon={<DownloadIcon />} disabled={loading} onClick={download}>
          {t('notetaker.recording.download')}
        </DuncitButton>
        {source && (
          // The Transcript tab holds the words of this audio.
          <Box component="audio" controls autoPlay src={source} aria-label={t('notetaker.recording.title')} sx={{ width: { xs: '100%', sm: 360 } }}>
            <track kind="captions" />
          </Box>
        )}
      </Stack>
    </Box>
  );
}
