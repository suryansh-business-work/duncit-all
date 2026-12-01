import { List, ListItem, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { clock } from '../shared/format';
import type { RecordingDetail } from './queries';
import { VoiceNoteRecorder } from './voice-note';

interface Props {
  recording: RecordingDetail;
  canAdd: boolean;
  onSeek: (ms: number) => void;
  /** Where the player is now, in milliseconds. */
  place: () => number;
}

/** What people said about moments of the recording. Pressing one moves the player there. */
export default function VoiceNotes({ recording, canAdd, onSeek, place }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('simulatorStudio.voice.title')}>
      <Stack spacing={1}>
        {recording.voice_notes.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('simulatorStudio.voice.none')}
          </Typography>
        )}
        <List dense disablePadding aria-label={t('simulatorStudio.voice.title')}>
          {recording.voice_notes.map((note) => (
            <ListItem key={`${note.media_id}-${note.created_at}`} disablePadding>
              <ListItemButton onClick={() => onSeek(note.at_ms)}>
                <ListItemText
                  primary={note.note || t('simulatorStudio.voice.unnamed')}
                  secondary={t('simulatorStudio.voice.at', { vars: { place: clock(note.at_ms), time: formatDateTime(note.created_at) } })}
                />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
        {canAdd && <VoiceNoteRecorder recordingId={recording.id} place={place} />}
      </Stack>
    </SectionCard>
  );
}
