import { useId } from 'react';
import { Box, Typography } from '@mui/material';

import { DisclosureRow } from '../../components/DisclosureRow';
import type { StoreFaq } from '../../graphql/product';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** The rows sit in one card, with no hairline over the first. */
const CARD_SX = { bgcolor: T.surface, border: 1, borderColor: T.border, borderRadius: `${T.radius.card}px`, px: { xs: '16px', md: '28px' }, '& .MuiAccordion-root:first-of-type': { borderTop: 0 } } as const;

/** The product's questions and answers, every answer open to read. */
export function ProductFaqs({ faqs }: Readonly<{ faqs: StoreFaq[] }>) {
  const { t } = useStoreT();
  const headingId = useId();
  return (
    <Box component="section" aria-labelledby={headingId} data-testid="product-faqs">
      <Typography id={headingId} variant="h2" sx={{ mb: '20px' }}>
        {t('ecommStore.product.questions')}
      </Typography>
      <Box sx={CARD_SX}>
        {faqs.map((faq) => (
          <DisclosureRow key={faq.question} title={faq.question} open data-testid="product-faq">
            <Typography sx={{ whiteSpace: 'pre-line' }}>{faq.answer}</Typography>
          </DisclosureRow>
        ))}
      </Box>
    </Box>
  );
}
