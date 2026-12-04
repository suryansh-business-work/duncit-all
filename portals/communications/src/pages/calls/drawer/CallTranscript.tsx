import { useState } from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmFilterSegments } from '@duncit/utils';
import type { CallLogRow } from '../queries';
import DrawerSection from './DrawerSection';

/**
 * What was said, by speaker, searchable. A call transcribed after it ended has
 * no segments, only the text, which is shown as it is.
 */
export default function CallTranscript({ log }: Readonly<{ log: CallLogRow }>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const segments = log.transcript_segments;

  if (segments.length === 0) {
    return (
      <DrawerSection title={t('tech.calls.transcript')}>
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: log.transcript ? 'text.primary' : 'text.secondary' }}>
          {log.transcript || t('tech.calls.noTranscript')}
        </Typography>
      </DrawerSection>
    );
  }

  const shown = crmFilterSegments(segments, query);
  return (
    <DrawerSection title={t('tech.calls.transcript')}>
      <TextField
        size="small"
        label={t('crm.call.transcriptSearch')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown.length === 0 ? (
        <Typography variant="body2" role="status" sx={{ color: 'text.secondary' }}>
          {t('crm.call.transcriptNoMatch', { vars: { query } })}
        </Typography>
      ) : (
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
          {shown.map((segment) => (
            <Box component="li" key={`${segment.speaker}-${segment.seq}`}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                {segment.speaker === 'AGENT' ? t('tech.calls.speakerAgent') : t('crm.call.speakerLead')}
              </Typography>
              <Typography variant="body2">{segment.text}</Typography>
            </Box>
          ))}
        </Box>
      )}
    </DrawerSection>
  );
}
