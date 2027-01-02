import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { SURFACE_SX } from '../theme';

interface Props {
  /** The one icon — drawn in the accent on a soft disc. */
  icon: ReactNode;
  /** The one line the empty state says. */
  title: string;
  /** Optional muted line right under the title. */
  hint?: string;
  /** Optional CTA; needs `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  /** The screen's own id for this empty state (native passes e.g. `badges-empty`). */
  testId?: string;
  /** The button's own id when a screen already names it; else `${testId}-action`. */
  actionTestId?: string;
  /** Optional glyph before the CTA's label. */
  actionIcon?: ReactNode;
}

/**
 * The calm empty state every list shares: a card with one icon on a soft disc,
 * a bold line (with an optional hint under it) and an optional full-width pill.
 * Native twin: components/EmptyState.
 */
export default function EmptyState({
  icon,
  title,
  hint,
  actionLabel,
  onAction,
  testId = 'empty-state',
  actionTestId,
  actionIcon,
}: Readonly<Props>) {
  return (
    <Stack data-testid={testId} spacing={1.5} sx={{ ...SURFACE_SX, textAlign: 'center', py: 3, px: 2 }}>
      <Box
        sx={(theme) => ({
          width: 40,
          height: 40,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          bgcolor: alpha(theme.palette.primary.main, 0.12),
          color: 'primary.main',
          '& svg': { fontSize: 24 },
        })}
      >
        {icon}
      </Box>
      <Stack spacing={0.5}>
        <Typography data-testid={`${testId}-title`} sx={{ fontSize: '1.1875rem', lineHeight: '26px', fontWeight: 700 }}>{title}</Typography>
        {hint ? (
          <Typography data-testid={`${testId}-hint`} variant="body2" sx={{ color: 'text.secondary' }}>{hint}</Typography>
        ) : null}
      </Stack>
      {actionLabel && onAction ? (
        <DuncitButton data-testid={actionTestId ?? `${testId}-action`} variant="contained" size="large" fullWidth startIcon={actionIcon} onClick={onAction}>
          {actionLabel}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
