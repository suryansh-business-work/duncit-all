import { Box, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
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

/** The signup card: the one thing at the bottom of every page that asks for something. */
const SIGNUP_SX = {
  mt: '28px',
  maxWidth: 520,
  bgcolor: T.surface,
  border: 1,
  borderColor: T.border,
  borderRadius: `${T.radius.card}px`,
  p: { xs: '18px', md: '24px' },
} as const;

/** The footer's opening: the logo, the operator's tagline set large, the newsletter card, and two of the store's pets beside them. */
export function FooterBrand() {
  const { t } = useStoreT();
  const { tagline } = useStoreSettings();
  const lines = linesOf(tagline.trim());
  const newsletter = t('ecommStore.footer.newsletterTitle');
  return (
    <Box sx={BAND_SX}>
      <Box sx={{ minWidth: 0, pb: { xs: '24px', md: '56px' } }}>
        <StoreLogo height={36} />
        {lines.length > 0 ? (
          <Typography variant="h2" component="p" sx={{ mt: '16px', fontSize: { xs: '2.25rem', md: '3rem' }, lineHeight: 1.04 }}>
            {lines.map((line) => (
              <Box component="span" key={line} sx={{ display: 'block' }}>
                {line}
              </Box>
            ))}
          </Typography>
        ) : null}
        <Box component="section" aria-label={newsletter} sx={SIGNUP_SX}>
          <Typography component="h2" sx={{ mb: '12px', fontSize: '1.125rem', fontWeight: 600 }}>
            {newsletter}
          </Typography>
          <NewsletterForm />
          <Typography sx={{ mt: '4px', fontSize: '0.875rem', color: T.muted }}>{t('ecommStore.newsletter.emailHint')}</Typography>
        </Box>
      </Box>
      <StoreImage src="/store-art/hero-home.webp" alt="" width={484} height={360} sx={{ maxHeight: { xs: 220, md: 360 }, objectPosition: { xs: 'center bottom', md: 'right bottom' } }} />
    </Box>
  );
}
