import { Box, Typography } from '@mui/material';
import { formatTime } from '@duncit/app-settings';

export interface TranscriptBubbleProps {
  /** `AGENT` (the agent, or the AI speaking for them) sits on the right; anyone else on the left. */
  speaker: string;
  text: string;
  /** ISO time the line was spoken; the time is left out when it is unknown. */
  at?: string | null;
  /** Who the agent's lines are from, already translated. */
  agentLabel: string;
  /** Who the contact's lines are from, already translated. */
  leadLabel: string;
}

/**
 * One spoken line of a call transcript as a chat bubble, with who spoke and
 * when. Render it inside a list (`<ul>`/`<ol>`): it is an `<li>`.
 */
export function TranscriptBubble({ speaker, text, at, agentLabel, leadLabel }: Readonly<TranscriptBubbleProps>) {
  const mine = speaker === 'AGENT';
  return (
    <Box
      component="li"
      data-speaker={speaker}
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
        {mine ? agentLabel : leadLabel}
        {at ? ` · ${formatTime(new Date(at))}` : ''}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {text}
      </Typography>
    </Box>
  );
}
