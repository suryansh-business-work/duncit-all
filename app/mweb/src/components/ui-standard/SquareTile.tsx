import type { ReactNode } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { AIRY } from './layout';

interface Props {
  label: string;
  icon: ReactNode;
  selected: boolean;
  onClick: () => void;
  testId?: string;
}

/** The icon's square. */
const TILE = 64;

/**
 * The standard's tile for a rail of choices (Home's categories): the icon on a
 * rounded square, its one-line label under it; selected = the accent fill. A
 * real button with `aria-pressed`. Native twin: SquareTile.
 */
export default function SquareTile({ label, icon, selected, onClick, testId }: Readonly<Props>) {
  return (
    <ButtonBase
      data-testid={testId}
      aria-pressed={selected}
      onClick={onClick}
      sx={(theme) => ({
        flex: '0 0 auto',
        minWidth: TILE,
        maxWidth: TILE + 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        borderRadius: AIRY.radius,
        '&:focus-visible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <Box
        component="span"
        aria-hidden
        sx={(theme) => ({
          width: TILE,
          height: TILE,
          display: 'grid',
          placeItems: 'center',
          borderRadius: AIRY.radius,
          overflow: 'hidden',
          bgcolor: selected ? 'primary.main' : 'background.paper',
          color: selected ? 'primary.contrastText' : 'accent.main',
          transition: theme.transitions.create(['background-color', 'color'], {
            duration: theme.transitions.duration.shorter,
          }),
        })}
      >
        {icon}
      </Box>
      <Typography
        component="span"
        noWrap
        sx={{ maxWidth: '100%', fontSize: 12, fontWeight: selected ? 700 : 500, lineHeight: '16px', color: 'text.primary' }}
      >
        {label}
      </Typography>
    </ButtonBase>
  );
}
