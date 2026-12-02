import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { UI } from './layout';

interface Props {
  label: string;
  icon: ReactNode;
  selected: boolean;
  onClick: () => void;
  testId?: string;
}

/** The tile's footprint, as the mockup draws it. */
const WIDTH = 64;
const HEIGHT = 72;

/**
 * The standard's square tile: an icon over a short label on the surface; the
 * selected one is filled with the accent and its icon and label turn to the
 * accent's own text colour. A real button with `aria-pressed`. Native twin:
 * SquareTile.
 */
export default function SquareTile({ label, icon, selected, onClick, testId }: Readonly<Props>) {
  return (
    <Box
      component="button"
      type="button"
      data-testid={testId}
      aria-pressed={selected}
      onClick={onClick}
      sx={(theme) => ({
        flex: '0 0 auto',
        width: WIDTH,
        height: HEIGHT,
        p: 0.5,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.75,
        borderRadius: UI.tileRadius,
        border: '1px solid',
        borderColor: selected ? 'primary.main' : 'var(--duncit-card-border)',
        bgcolor: selected ? 'primary.main' : 'background.paper',
        color: selected ? 'primary.contrastText' : 'text.primary',
        font: 'inherit',
        cursor: 'pointer',
        transition: theme.transitions.create(['background-color', 'color'], { duration: theme.transitions.duration.shorter }),
        '&:focus-visible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        // An admin picture fills its slot instead of floating in it.
        '& img': { width: 26, height: 26, objectFit: 'cover', borderRadius: '50%' },
      })}
    >
      <Box component="span" aria-hidden sx={{ display: 'grid', placeItems: 'center', height: 26 }}>
        {icon}
      </Box>
      <Typography
        component="span"
        noWrap
        sx={{ maxWidth: '100%', fontSize: 12, fontWeight: 600, lineHeight: 1.2, color: 'inherit' }}
      >
        {label}
      </Typography>
    </Box>
  );
}
