import type { ReactNode } from 'react';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import { Box, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';

export type MessageTone = 'error' | 'hint' | 'success';

export interface CardMessage {
  /** The element id a field points at with `aria-describedby`. */
  id: string;
  /** Nothing is drawn while there is nothing to say. */
  text?: string | null;
  tone: MessageTone;
}

const TONE_COLOR: Record<MessageTone, string> = {
  error: 'error.main',
  hint: 'text.secondary',
  success: 'success.main',
};

interface Props {
  children: ReactNode;
  messages?: CardMessage[];
}

/** One line under the card — hoisted (S6478). */
function Message({ id, text, tone }: Readonly<CardMessage>) {
  return (
    <Stack
      id={id}
      data-testid={id}
      direction="row"
      spacing={0.75}
      role={tone === 'error' ? 'alert' : 'status'}
      sx={{ alignItems: 'flex-start', color: TONE_COLOR[tone], px: 0.75 }}
    >
      {tone === 'error' && <ErrorOutlineRoundedIcon aria-hidden fontSize="small" />}
      {tone === 'success' && <CheckRoundedIcon aria-hidden fontSize="small" />}
      <Typography variant="body2">{text}</Typography>
    </Stack>
  );
}

/**
 * The joined input card: every field of one step sits in one rounded card,
 * separated by hairlines, and what has to be said about them is said below it.
 * Native twin: app/mobile-app's auth field card.
 */
export default function JoinedCard({ children, messages = [] }: Readonly<Props>) {
  return (
    <Stack spacing={1}>
      <Box
        data-testid="joined-card"
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radii.lg}px`,
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        {children}
      </Box>
      {messages
        .filter((message) => Boolean(message.text))
        .map((message) => (
          <Message key={message.id} {...message} />
        ))}
    </Stack>
  );
}
