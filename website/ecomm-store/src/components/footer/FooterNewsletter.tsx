import { Box, Typography } from '@mui/material';

import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { NewsletterForm } from '../newsletter-form';

/** The newsletter signup: the one thing at the bottom of every page that asks for something. */
export function FooterNewsletter() {
  const { t } = useStoreT();
  const title = t('ecommStore.footer.newsletterTitle');
  return (
    <Box component="section" aria-label={title} sx={{ maxWidth: 420 }}>
      <Typography component="h2" sx={{ mb: '8px', fontSize: '0.8125rem', fontWeight: 700 }}>
        {title}
      </Typography>
      <NewsletterForm />
      <Typography sx={{ mt: '4px', fontSize: '0.8125rem', color: T.muted }}>{t('ecommStore.newsletter.emailHint')}</Typography>
    </Box>
  );
}
