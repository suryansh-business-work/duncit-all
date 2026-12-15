import { Box, Typography } from '@mui/material';
import { formatTime, useTranslation } from '@duncit/app-settings';
import type { CallLogRow } from '../queries';

type Segment = CallLogRow['transcript_segments'][number];

/**
 * One spoken line as a chat bubble, as the CRM call window shows it: the agent
 * (or the AI speaking for them) on the right, the contact on the left, each
 * with who spoke and when.
 */
export default function TranscriptBubble({ segment }: Readonly<{ segment: Segment }>) {
  const { t } = useTranslation();
  const mine = segment.speaker === 'AGENT';
  return (
    <Box
      component="li"
      data-speaker={segment.speaker}
      sx={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '85%',
        px: 1.5,
        py: 1,
        borderRadius: 2,
        bgcolor: mine ? 'primary.main' : 'action.hover',
        color: mine ? 'primary.contrastText' : 'text.primary',
      }}
    >
      <Typography variant="caption" component="p" sx={{ fontWeight: 700, opacity: 0.85 }}>
        {mine ? t('tech.calls.speakerAgent') : t('crm.call.speakerLead')}
        {segment.at ? ` · ${formatTime(new Date(segment.at))}` : ''}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {segment.text}
      </Typography>
    </Box>
  );
}
