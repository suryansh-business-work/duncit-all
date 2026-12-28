import { Box, Typography } from '@mui/material';

import { DisclosureRow } from '../../../components/DisclosureRow';
import { useStoreT } from '../../../i18n';
import { SPLIT_SX } from '../../../theme/layout';
import type { SectionProps } from './types';

/** FAQS: the operator's questions as rows that open, beside their heading. */
export function FaqsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.items.length === 0) return null;
  const title = section.title || t('ecommStore.home.faqs');
  return (
    <Box component="section" aria-label={title} sx={SPLIT_SX}>
      <Box>
        <Typography variant="h2">{title}</Typography>
        {section.subtitle ? (
          <Typography color="text.secondary" sx={{ mt: '16px', maxWidth: '24em' }}>
            {section.subtitle}
          </Typography>
        ) : null}
      </Box>
      <div>
        {section.items.map((item) => (
          <DisclosureRow key={item.id} title={item.title}>
            <Typography sx={{ maxWidth: '44em' }}>{item.subtitle}</Typography>
          </DisclosureRow>
        ))}
      </div>
    </Box>
  );
}
