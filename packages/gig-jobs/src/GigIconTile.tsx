import { Box } from '@mui/material';
import type { SvgIconProps } from '@mui/material';
import type { ComponentType } from 'react';

interface Props {
  icon: ComponentType<SvgIconProps>;
  /** Edge of the square, in px. */
  size?: number;
  selected?: boolean;
  /** On a card the tile is tinted; on the page ground it is a surface. */
  tone?: 'tint' | 'surface';
}

/** The rounded square a gig's category or fact is drawn in. */
export default function GigIconTile({ icon: Icon, size = 44, selected = false, tone = 'tint' }: Readonly<Props>) {
  const rest = tone === 'tint' ? 'action.hover' : 'background.paper';
  const ink = tone === 'tint' ? 'primary.main' : 'text.secondary';
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: 2,
        bgcolor: selected ? 'primary.main' : rest,
        color: selected ? 'primary.contrastText' : ink,
      }}
    >
      <Icon />
    </Box>
  );
}
