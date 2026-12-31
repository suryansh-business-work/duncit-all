import { Box, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

interface Props {
  items: string[];
  /** Tints the check beside each item. */
  tint: 'accent' | 'success';
}

/** What the pod offers (or its perks), two to a row: a check on a tile beside
 * the words. Native twin: ChipList in components/details/PodSections. */
export default function PodChipList({ items, tint }: Readonly<Props>) {
  return (
    <Box
      component="ul"
      data-testid="pod-chip-list"
      sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}
    >
      {items.map((item, i) => {
        const chipKey = `${item}-${i}`;
        return (
          <Box
            component="li"
            key={chipKey}
            data-testid={`pod-chip-${chipKey}`}
            sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}
          >
            <Box
              aria-hidden
              sx={{
                width: 48,
                height: 48,
                flex: '0 0 auto',
                display: 'grid',
                placeItems: 'center',
                borderRadius: 1,
                bgcolor: 'background.paper',
                color: `${tint}.main`,
              }}
            >
              <CheckRoundedIcon />
            </Box>
            <Typography
              component="span"
              sx={{ minWidth: 0, fontSize: 14, fontWeight: 500, lineHeight: '20px', overflowWrap: 'anywhere' }}
            >
              {item}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}
