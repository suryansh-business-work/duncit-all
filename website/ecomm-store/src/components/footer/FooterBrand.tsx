import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { StoreLogo } from '../StoreLogo';

/** "Happy Tails. Happier Days.": one sentence to a line. */
const linesOf = (tagline: string): string[] => tagline.split(/(?<=\.)\s+/).filter(Boolean);

/** The logo and the operator's tagline, at the head of the footer's columns. A phone shows the columns alone. */
export function FooterBrand() {
  const { tagline } = useStoreSettings();
  const lines = linesOf(tagline.trim());
  return (
    <Box sx={{ display: { xs: 'none', md: 'block' }, minWidth: 0 }}>
      <StoreLogo height={34} />
      {lines.length > 0 ? (
        <Typography variant="h2" component="p" sx={{ mt: '12px', fontSize: { xs: '1.75rem', md: '1.75rem' }, lineHeight: 1.1 }}>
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
