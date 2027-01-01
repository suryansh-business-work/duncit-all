import { useState } from 'react';
import { Box, Stack } from '@mui/material';
import { reactionGroups } from '@duncit/utils';
import { POP_SX } from './chatMotion';

interface Props {
  messageId: string;
  /** One row per member per emoji. */
  reactions?: readonly { user_id: string; emoji: string }[] | null;
}

/** A line's reactions as one chip per emoji, overlapping the bubble's foot. */
export default function ReactionRow({ messageId, reactions }: Readonly<Props>) {
  const groups = reactionGroups(reactions, null);
  const [opening] = useState(() => new Set(groups.map((group) => group.emoji)));
  if (groups.length === 0) return null;

  return (
    <Stack direction="row" spacing={0.5} sx={{ mt: '-6px', px: 1, flexWrap: 'wrap', position: 'relative' }}>
      {groups.map((group) => (
        <Box
          key={group.emoji}
          data-testid={`reaction-${messageId}-${group.emoji}`}
          data-fresh={opening.has(group.emoji) ? undefined : true}
          sx={{
            fontSize: 12,
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: '1px solid var(--duncit-card-border)',
            // A reaction count is a pill like a Chip, so it keeps its round ends.
            borderRadius: '999px',
            px: 0.75,
            py: 0.125,
            ...(opening.has(group.emoji) ? {} : POP_SX),
          }}
        >
          {group.emoji} {group.count}
        </Box>
      ))}
    </Stack>
  );
}
