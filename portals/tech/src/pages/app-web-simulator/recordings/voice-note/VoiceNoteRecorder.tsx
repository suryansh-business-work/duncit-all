import { useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import StopIcon from '@mui/icons-material/Stop';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { clock } from '../../shared/format';
import type { KeyMap } from '../../shared/labels';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import { ADD_VOICE_NOTE } from '../queries';
import { uploadVoiceNote } from './uploadVoiceNote';
import { useVoiceRecorder, type VoiceClip } from './useVoiceRecorder';
import VoiceNoteFormBody from './voiceNote.form';
import type { VoiceNoteForm } from './voiceNote.types';

const PROBLEM_KEY: KeyMap = {
  UNSUPPORTED: 'simulatorStudio.voice.unsupported',
  PERMISSION: 'simulatorStudio.voice.permission',
  EMPTY: 'simulatorStudio.voice.empty',
};

interface Props {
  recordingId: string;
  /** Where the player is now, in milliseconds: the note belongs there. */
  place: () => number;
}

/** Records a voice note at this moment of the recording, plays it back, and keeps it. */
export default function VoiceNoteRecorder({ recordingId, place }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { recording, clip, problem, start, stop, drop } = useVoiceRecorder();
  const { busy, run } = useSimulatorAction('SimulatorVoiceNote');
  const [add] = useMutation(ADD_VOICE_NOTE);
  const [atMs, setAtMs] = useState(0);

  const begin = async () => {
    setAtMs(place());
    await start();
  };
  const keep = async (taken: VoiceClip, { note }: VoiceNoteForm) => {
    const saved = await run(
      'add',
      async () => {
        const media_id = await uploadVoiceNote(client, taken, t('simulatorStudio.voice.uploadFailed'));
        return add({ variables: { id: recordingId, input: { media_id, at_ms: atMs, note } } });
      },
      t('simulatorStudio.voice.saved'),
    );
    if (saved) drop();
  };

  return (
    <Stack spacing={1}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('simulatorStudio.voice.hint')}
      </Typography>
      <Box role="status">
        {recording && <Alert severity="error">{t('simulatorStudio.voice.recording', { vars: { time: clock(atMs) } })}</Alert>}
        {problem && <Alert severity="warning">{t(PROBLEM_KEY[problem])}</Alert>}
      </Box>
      {!recording && !clip && (
        <DuncitButton variant="outlined" startIcon={<MicIcon />} onClick={begin} sx={{ alignSelf: 'flex-start' }}>
          {t('simulatorStudio.voice.start')}
        </DuncitButton>
      )}
      {recording && (
        <DuncitButton variant="contained" color="error" startIcon={<StopIcon />} onClick={stop} sx={{ alignSelf: 'flex-start' }}>
          {t('simulatorStudio.voice.stop')}
        </DuncitButton>
      )}
      {clip && (
        <>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the person plays back their own voice before keeping it; there is no caption of it yet */}
          <Box component="audio" controls src={clip.preview} aria-label={t('simulatorStudio.voice.preview')} sx={{ width: '100%' }} />
          <VoiceNoteFormBody busy={busy} onSubmit={(values) => keep(clip, values)} onCancel={drop} />
        </>
      )}
    </Stack>
  );
}
