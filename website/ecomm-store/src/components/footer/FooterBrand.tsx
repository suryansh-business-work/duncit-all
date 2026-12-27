import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';
import { NewsletterForm } from '../newsletter-form';
import { StoreImage } from '../StoreImage';
import { StoreLogo } from '../StoreLogo';

/** "Happy Tails. Happier Days.": one sentence to a line. */
const linesOf = (tagline: string): string[] => tagline.split(/(?<=\.)\s+/).filter(Boolean);

const BAND_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 6fr) minmax(0, 5fr)' },
  columnGap: '64px',
  alignItems: 'end',
} as const;

/** The footer's opening: the operator's tagline set large (the logo while there is none), the newsletter, and two of the store's pets on the line under them. */
export function FooterBrand() {
  const { t } = useStoreT();
  const { tagline } = useStoreSettings();
  const lines = linesOf(tagline.trim());
  const newsletter = t('ecommStore.footer.newsletterTitle');
  return (
    <Box sx={BAND_SX}>
      <Box sx={{ minWidth: 0, pb: { xs: '32px', md: '56px' } }}>
        {lines.length === 0 ? <StoreLogo height={36} /> : null}
        {lines.length > 0 ? (
          <Typography variant="h2" component="p" sx={{ fontSize: { xs: '2.625rem', md: '3.75rem' }, lineHeight: 1.04 }}>
            {lines.map((line) => (
              <Box component="span" key={line} sx={{ display: 'block' }}>
                {line}
              </Box>
            ))}
          </Typography>
        ) : null}
        <Box component="section" aria-label={newsletter} sx={{ mt: '28px', maxWidth: 460 }}>
          <Typography component="h2" sx={{ mb: '12px', fontSize: '1.0625rem' }}>
            {newsletter}
          </Typography>
          <NewsletterForm source="WEBSITE_FOOTER" />
        </Box>
      </Box>
      <StoreImage src="/store-art/hero-home.webp" alt="" width={484} height={360} sx={{ maxHeight: { xs: 220, md: 360 }, objectPosition: { xs: 'left bottom', md: 'right bottom' } }} />
    </Box>
  );
}
