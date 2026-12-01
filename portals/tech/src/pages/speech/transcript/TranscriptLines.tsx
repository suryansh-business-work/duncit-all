import { useMemo, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { UPDATE_TRANSCRIPT, type TranscriptView } from '../queries';
import { playTime, useAction } from '../shared';

type Line = TranscriptView['segments'][number];

interface Props {
  transcript: TranscriptView;
  /** Where the recording plays from; empty when its owner plays it. */
  mediaUrl: string;
  onSaved: () => Promise<unknown>;
}

const speakerName = (line: Line, transcript: TranscriptView): string => {
  if (!line.speaker) return '';
  return transcript.speaker_names.find((row) => row.speaker === line.speaker)?.name || line.speaker;
};

interface LineRowProps {
  line: Line;
  name: string;
  timed: boolean;
  current: boolean;
  onPlay: (ms: number) => void;
}

function LineRow({ line, name, timed, current, onPlay }: Readonly<LineRowProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.5} aria-current={current ? 'true' : undefined} sx={{ alignItems: 'baseline', px: 1, py: 0.5, borderRadius: 1, bgcolor: current ? 'action.selected' : undefined }}>
      {timed ? (
        <DuncitButton size="small" variant="text" aria-label={t('speech.transcript.playFrom', { vars: { time: playTime(line.start_ms) } })} onClick={() => onPlay(line.start_ms)}>
          {playTime(line.start_ms)}
        </DuncitButton>
      ) : null}
      <Typography variant="body2" dir="auto">
        {name ? <strong>{name}: </strong> : null}
        {line.text}
      </Typography>
    </Stack>
  );
}

/** The words in step with the recording: play from a line, find one, correct them. */
export default function TranscriptLines({ transcript, mediaUrl, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const player = useRef<HTMLAudioElement | null>(null);
  const [at, setAt] = useState(-1);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<string[] | null>(null);
  const [save] = useMutation(UPDATE_TRANSCRIPT);
  const { run, pending } = useAction();
  const wanted = search.trim().toLowerCase();
  const lines = useMemo(() => transcript.segments.filter((line) => !wanted || line.text.toLowerCase().includes(wanted)), [transcript.segments, wanted]);

  const play = (ms: number) => {
    const { current } = player;
    if (!current) return;
    current.currentTime = ms / 1000;
    current.play().catch(() => undefined);
  };
  const submit = async (texts: string[]) => {
    const segments = transcript.segments.map((line, index) => ({ start_ms: line.start_ms, end_ms: line.end_ms, speaker: line.speaker, text: texts[index] })).filter((line) => line.text.trim());
    const speaker_names = transcript.speaker_names.map(({ speaker, name }) => ({ speaker, name }));
    const input = { segments, speaker_names, revision: transcript.revision };
    if (await run('save', () => save({ variables: { transcript_id: transcript.id, input } }), t('speech.transcript.saved'))) setDraft(null);
    await onSaved();
  };

  return (
    <Stack spacing={2}>
      {mediaUrl ? (
        // The transcript below is this recording's captions.
        <audio ref={player} controls preload="metadata" src={mediaUrl} aria-label={t('speech.transcript.player')} style={{ width: '100%' }} onTimeUpdate={(event) => setAt(event.currentTarget.currentTime * 1000)}>
          <track kind="captions" />
        </audio>
      ) : null}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
        <TextField size="small" fullWidth disabled={draft !== null} label={t('speech.transcript.search')} value={search} onChange={(event) => setSearch(event.target.value)} helperText={wanted ? t('speech.transcript.searchCount', { vars: { count: lines.length } }) : undefined} />
        {draft ? (
          <Stack direction="row" spacing={1}>
            <DuncitButton loading={pending === 'save'} onClick={() => submit(draft)}>
              {t('speech.transcript.save')}
            </DuncitButton>
            <DuncitButton variant="text" onClick={() => setDraft(null)}>
              {t('speech.transcript.cancel')}
            </DuncitButton>
          </Stack>
        ) : (
          <DuncitButton variant="outlined" onClick={() => setDraft(transcript.segments.map((line) => line.text))}>
            {t('speech.transcript.edit')}
          </DuncitButton>
        )}
      </Stack>
      <Box sx={{ maxHeight: 520, overflowY: 'auto' }}>
        {draft
          ? transcript.segments.map((line, index) => (
              <TextField
                key={`${line.start_ms}-${line.end_ms}-${line.text}`}
                fullWidth
                multiline
                size="small"
                margin="dense"
                label={t('speech.transcript.line', { vars: { time: playTime(line.start_ms) } })}
                value={draft[index]}
                onChange={(event) => setDraft(draft.map((text, row) => (row === index ? event.target.value : text)))}
              />
            ))
          : lines.map((line) => (
              <LineRow key={`${line.start_ms}-${line.end_ms}-${line.text}`} line={line} name={speakerName(line, transcript)} timed={transcript.timed} current={transcript.timed && at >= line.start_ms && at < line.end_ms} onPlay={play} />
            ))}
      </Box>
    </Stack>
  );
}
