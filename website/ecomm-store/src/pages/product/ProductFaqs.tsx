import { useId } from 'react';
import { Box, Typography } from '@mui/material';

import { DisclosureRow } from '../../components/DisclosureRow';
import type { StoreFaq } from '../../graphql/product';
import { useStoreT } from '../../i18n';
import { SPLIT_SX } from '../../theme/layout';

/** The product's questions and answers, one row each to open. */
export function ProductFaqs({ faqs }: Readonly<{ faqs: StoreFaq[] }>) {
  const { t } = useStoreT();
  const headingId = useId();
  return (
    <Box component="section" aria-labelledby={headingId} data-testid="product-faqs" sx={SPLIT_SX}>
      <Typography id={headingId} variant="h2" sx={{ fontSize: { xs: '1.875rem', md: '2.25rem' } }}>
        {t('ecommStore.product.questions')}
      </Typography>
      <div>
        {faqs.map((faq) => (
          <DisclosureRow key={faq.question} title={faq.question} data-testid="product-faq">
            <Typography sx={{ whiteSpace: 'pre-line' }}>{faq.answer}</Typography>
          </DisclosureRow>
        ))}
      </div>
    </Box>
  );
}
