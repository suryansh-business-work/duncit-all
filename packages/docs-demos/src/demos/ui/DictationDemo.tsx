import { Paper, Stack } from '@mui/material';
import { useState } from 'react';
import MicNoneOutlinedIcon from '@mui/icons-material/MicNoneOutlined';
import { DictationBar, DictationMicButton } from '@duncit/ui';
import type { DictationMode } from '@duncit/utils';

export interface DictationMock {
  mode: DictationMode;
  live_supported: boolean;
  heard: string;
  reading: boolean;
}

const LABELS = {
  open: 'Voice typing options',
  title: 'Voice typing',
  unavailable: 'Live words are not available on this device. Your words will appear after you stop.',
  modes: {
    LIVE: { label: 'Live', hint: 'Words appear as you speak.' },
    LIVE_ACCURATE: { label: 'Live + accuracy check', hint: 'Words appear as you speak, then your voice is read again when you stop for a more accurate result.' },
  },
};
const BAR_LABELS = { cancel: 'Cancel', done: 'Stop and edit', send: 'Stop and send', listening: 'Listening…', reading: 'Turning your voice into text…' };
const LEVELS = [0.1, 0.4, 0.8, 0.5, 0.9, 0.3, 0.6, 0.2];

/**
 * The chat mic with its up arrow, and the recording bar writing the words live.
 * Hoisted for the same reason as `SpotsDemo`: it holds the chosen mode.
 */
export function DictationDemo({ mock }: Readonly<{ mock: DictationMock }>) {
  const [mode, setMode] = useState<DictationMode>(mock.mode);
  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 1, borderRadius: 3, display: 'flex', justifyContent: 'flex-end' }}>
        <DictationMicButton micLabel="Speak your message" micIcon={<MicNoneOutlinedIcon />} onStart={() => undefined} mode={mode} onModeChange={setMode} liveSupported={mock.live_supported} labels={LABELS} />
      </Paper>
      <Paper variant="outlined" sx={{ p: 1, borderRadius: 3 }}>
        <DictationBar levels={LEVELS} reading={mock.reading} heard={mock.heard} labels={BAR_LABELS} onEnd={() => undefined} />
      </Paper>
    </Stack>
  );
}
