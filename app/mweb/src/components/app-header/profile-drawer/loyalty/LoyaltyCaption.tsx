import { Box, Typography, keyframes } from '@mui/material';
import { splitAround } from '@duncit/utils';
import { useFaceColors } from './useFaceColors';
import type { LoyaltyTeaserLine } from './useLoyaltyTeaser';

const rise = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

/** The teaser line, sliding up into place, its number in the face's colour. */
export default function LoyaltyCaption({ line, moving }: Readonly<{ line: LoyaltyTeaserLine; moving: boolean }>) {
  const { ink } = useFaceColors(line.face);
  const [before, part, after] = splitAround(line.text, line.highlight);

  return (
    <Typography
      key={line.text}
      component="span"
      data-testid="loyalty-caption"
      noWrap
      sx={{ display: 'block', fontSize: 12, color: 'text.secondary', animation: moving ? `${rise} 450ms ease-out` : 'none' }}
    >
      {before}
      <Box component="span" sx={{ fontWeight: 700, color: ink }}>
        {part}
      </Box>
      {after}
    </Typography>
  );
}
