import { ButtonBase, Paper, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import GroupLabel from '../../components/GroupLabel';
import { SURFACE_SX } from '../../theme';
import type { FaqItem } from './faqQueries';
import { useTranslation } from '../../i18n/useTranslation';

interface FrequentlyAskedProps {
  faqs: FaqItem[];
  onOpen: (faq: FaqItem) => void;
}

/** "Frequently Asked" — the top questions as rows of one card; a row opens its
 * answer. Native twin: components/support/FrequentlyAsked. */
export default function FrequentlyAsked({ faqs, onOpen }: Readonly<FrequentlyAskedProps>) {
  const { t } = useTranslation();
  if (faqs.length === 0) return null;
  return (
    <Stack data-testid="frequently-asked" spacing={1}>
      <GroupLabel testId="frequently-asked-header" title={t('mweb.supportHub.frequentlyAsked')} />
      <Paper sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
        {faqs.map((faq, index) => (
          <ButtonBase
            key={faq.id}
            data-testid={`faq-card-${faq.id}`}
            onClick={() => onOpen(faq)}
            aria-label={faq.question}
            sx={{
              width: '100%',
              minHeight: 56,
              px: 2,
              py: 1,
              gap: 1.5,
              textAlign: 'left',
              justifyContent: 'space-between',
              borderTop: index === 0 ? 0 : 1,
              borderColor: 'divider',
            }}
          >
            <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.3 }}>{faq.question}</Typography>
            <ExpandMoreRoundedIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
          </ButtonBase>
        ))}
      </Paper>
    </Stack>
  );
}
