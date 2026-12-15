import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import { crmFilterSegments } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import type { TranscriptSegment } from '../../api/call.gql';
import { TranscriptBubble } from '@duncit/ui';

interface Props {
  segments: TranscriptSegment[];
  /** Live transcription is on in the Tech portal. */
  enabled: boolean;
}

/** Segments whose text contains the query, case-insensitively — shared with the CRM app. */
export const filterSegments = crmFilterSegments;

/**
 * The call as it is spoken, as a chat: the contact's lines on the left, yours
 * on the right, each with when it was said, and a search box. New lines are announced politely to screen readers, and
 * the list follows the newest line unless the agent is searching.
 */
export default function CallTranscriptPanel({ segments, enabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => filterSegments(segments, query), [segments, query]);

  useEffect(() => {
    const list = listRef.current;
    if (list && !query) list.scrollTop = list.scrollHeight;
  }, [segments.length, query]);

  let empty: string | null = null;
  if (!enabled && segments.length === 0) empty = t('crm.call.transcriptOff');
  else if (segments.length === 0) empty = t('crm.call.transcriptEmpty');
  else if (shown.length === 0) empty = t('crm.call.transcriptNoMatch', { vars: { query: query.trim() } });

  return (
    <Stack spacing={1} sx={{ minHeight: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <SubtitlesIcon fontSize="small" color="primary" aria-hidden />
        <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700, flex: 1 }}>
          {t('crm.call.transcriptTitle')}
        </Typography>
      </Stack>
      {segments.length > 0 && (
        <TextField
          size="small"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('crm.call.transcriptSearch')}
          slotProps={{
            htmlInput: { 'aria-label': t('crm.call.transcriptSearch') },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
        />
      )}
      <Box ref={listRef} aria-live="polite" data-testid="call-transcript" sx={{ overflowY: 'auto', maxHeight: (theme) => theme.spacing(40), pr: 0.5 }}>
        {empty ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', py: 1 }}>
            {empty}
          </Typography>
        ) : (
          <Stack component="ol" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {shown.map((s) => (
              <TranscriptBubble key={`${s.speaker}-${s.seq}`} speaker={s.speaker} text={s.text} at={s.at} agentLabel={t('crm.call.speakerAgent')} leadLabel={t('crm.call.speakerLead')} />
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
