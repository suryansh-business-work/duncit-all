import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { auth } from '@duncit/auth-tokens';

interface Props {
  icon: ReactNode;
  invalid?: boolean;
  /** Before the input: the dial code of a phone number. */
  start?: ReactNode;
  /** After the input: the tick, or the show-password button. */
  end?: ReactNode;
  children: ReactNode;
}

/**
 * One row of the joined card. Focus raises it and draws the bar at its left
 * edge; an error draws the same bar in the error colour.
 */
export default function JoinedRow({ icon, invalid = false, start, end, children }: Readonly<Props>) {
  return (
    <Box
      className="duncit-joined-row"
      data-invalid={invalid || undefined}
      sx={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        gap: 1.75,
        minHeight: auth.fieldHeight,
        pl: 2.25,
        pr: 1.5,
        '.duncit-joined-row + &::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: (theme) => theme.spacing(7),
          right: 0,
          borderTop: 1,
          borderColor: 'divider',
        },
        '&::after': {
          content: '""',
          position: 'absolute',
          left: 0,
          top: (theme) => theme.spacing(1.5),
          bottom: (theme) => theme.spacing(1.5),
          width: 4,
          borderTopRightRadius: 4,
          borderBottomRightRadius: 4,
          bgcolor: invalid ? 'error.main' : 'text.primary',
          transform: invalid ? 'scaleY(1)' : 'scaleY(0)',
          transition: (theme) => theme.transitions.create('transform'),
        },
        '@media (prefers-reduced-motion: reduce)': { '&::after': { transition: 'none' } },
        '&:focus-within': { bgcolor: 'action.selected' },
        '&:focus-within::after': { transform: 'scaleY(1)' },
      }}
    >
      <Box aria-hidden sx={{ display: 'flex', flexShrink: 0, color: invalid ? 'error.main' : 'text.secondary' }}>
        {icon}
      </Box>
      {start}
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
      {end}
    </Box>
  );
}
