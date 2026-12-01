import type { ComponentType } from 'react';
import { Box, type SvgIconProps } from '@mui/material';
import { textOn, tokens } from '@duncit/theme';

interface Props {
  icon: ComponentType<SvgIconProps>;
  color: string;
}

/** A kind's icon on its own colour, with ink that reads on it. */
export default function IconTile({ icon: Icon, color }: Readonly<Props>) {
  return (
    <Box aria-hidden sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: 1.5, display: 'grid', placeItems: 'center', bgcolor: color, color: textOn(color, tokens.neutral[900]) }}>
      <Icon fontSize="small" />
    </Box>
  );
}
