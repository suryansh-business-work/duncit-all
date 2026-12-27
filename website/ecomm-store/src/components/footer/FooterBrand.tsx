import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { StoreLogo } from '../StoreLogo';

/** "Happy Tails. Happier Days.": one sentence to a line. */
const linesOf = (tagline: string): string[] => tagline.split(/(?<=\.)\s+/).filter(Boolean);

/** The footer's first column: the operator's tagline set large, or the logo while there is none. */
export function FooterBrand() {
  const { tagline } = useStoreSettings();
  const lines = linesOf(tagline.trim());
  return (
    <Box sx={{ minWidth: 0, gridColumn: { xs: '1 / -1', md: 'auto' } }}>
      {lines.length === 0 ? <StoreLogo height={36} /> : null}
      {lines.length > 0 ? (
        <Typography variant="h2" component="p" sx={{ fontSize: { xs: '2.625rem', md: '2.625rem' }, lineHeight: 1.05 }}>
          {lines.map((line) => (
            <Box component="span" key={line} sx={{ display: 'block' }}>
              {line}
            </Box>
          ))}
        </Typography>
      ) : null}
    </Box>
  );
}
