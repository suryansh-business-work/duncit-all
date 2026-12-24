import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { InputAdornment, List, ListItemButton, Paper, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { formatTutorialDuration, type CaptionCue } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { activeCueIndex, matchingCues, scrollRowIntoList, splitMatches } from './learningTranscript';

interface Props {
  cues: readonly CaptionCue[];
  /** Where the video is, in seconds. */
  position: number;
  onSeek: (seconds: number) => void;
}

interface RowProps {
  cue: CaptionCue;
  active: boolean;
  query: string;
  onSeek: (seconds: number) => void;
}

const Row = memo(function Row({ cue, active, query, onSeek }: Readonly<RowProps>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    // Only the list scrolls, never the page: the viewer may be reading something else further up.
    if (active && row?.parentElement) scrollRowIntoList(row.parentElement, row);
  }, [active]);
  return (
    <ListItemButton ref={ref} selected={active} aria-current={active ? 'true' : undefined} onClick={() => onSeek(cue.start_ms / 1000)} sx={{ gap: 1.5, alignItems: 'flex-start' }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(6) }}>
        {formatTutorialDuration(cue.start_ms / 1000)}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
        {splitMatches(cue.text, query).map((part, index) =>
          part.match ? (
            <Typography key={`${index}-${part.text}`} component="mark" variant="inherit" sx={{ bgcolor: 'warning.light', color: 'warning.contrastText' }}>
              {part.text}
            </Typography>
          ) : (
            part.text
          ),
        )}
      </Typography>
    </ListItemButton>
  );
});

/** Every spoken line with its time: search it, click a line to jump there, the one being said is marked and followed. */
export default function LearningTranscript({ cues, position, onSeek }: Readonly<Props>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => matchingCues(cues, query), [cues, query]);
  const active = activeCueIndex(cues, position * 1000);
  const searching = query.trim() !== '';
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }} data-testid="learning-transcript">
      <Stack spacing={1} sx={{ p: 1.5 }}>
        <Typography variant="subtitle1" component="h3">
          {t('learning.player.transcript')}
        </Typography>
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('learning.player.transcriptSearch')}
          slotProps={{
            htmlInput: { 'aria-label': t('learning.player.transcriptSearch') },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
        />
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {searching ? t('learning.player.transcriptMatches', { count: shown.length }) : ''}
        </Typography>
      </Stack>
      {cues.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary', p: 2 }}>
          {t('learning.player.transcriptEmpty')}
        </Typography>
      ) : (
        <List dense aria-label={t('learning.player.transcript')} sx={{ position: 'relative', maxHeight: (theme) => theme.spacing(45), overflow: 'auto' }}>
          {shown.map((index) => (
            <Row key={index} cue={cues[index] as CaptionCue} active={index === active} query={query} onSeek={onSeek} />
          ))}
        </List>
      )}
    </Paper>
  );
}
