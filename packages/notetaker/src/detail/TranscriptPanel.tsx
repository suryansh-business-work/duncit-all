import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, InputAdornment, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { QueryGuard, useDebouncedValue } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { clockOf } from '../meeting';
import { NOTETAKER_TRANSCRIPT, type NotetakerMeetingDetail, type NotetakerTranscriptRow } from '../operations';

const SEARCH_DEBOUNCE_MS = 300;

/** The Transcript tab: the lines in order, each with its time and (when known) speaker, searched on the server. */
export default function TranscriptPanel({ meeting }: Readonly<{ meeting: Pick<NotetakerMeetingDetail, 'id' | 'transcript_ready'> }>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const term = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const { data, loading, error } = useQuery<{ notetakerTranscript: NotetakerTranscriptRow[] }>(NOTETAKER_TRANSCRIPT, {
    variables: { id: meeting.id, search: term || null },
    skip: !meeting.transcript_ready,
  });
  if (!meeting.transcript_ready) return <Alert severity="info">{t('notetaker.transcript.notReady')}</Alert>;
  const lines = data?.notetakerTranscript ?? [];
  return (
    <Stack spacing={2} data-testid="notetaker-transcript">
      <TextField
        type="search"
        size="small"
        label={t('notetaker.transcript.search')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
      />
      <QueryGuard loading={loading && !data} error={error}>
        {lines.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} role="status">
            {t('notetaker.transcript.empty')}
          </Typography>
        ) : (
          <List dense disablePadding aria-label={t('notetaker.tab.transcript')}>
            {lines.map((line, index) => (
              <ListItem key={`${line.start_ms}-${index}`} disableGutters alignItems="flex-start">
                <ListItemText
                  primary={line.text}
                  secondary={[clockOf(line.start_ms), line.speaker].filter(Boolean).join(' · ')}
                  slotProps={{ secondary: { component: 'span' } }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </QueryGuard>
    </Stack>
  );
}
