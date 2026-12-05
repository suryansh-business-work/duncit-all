import { useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Chip, CircularProgress, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '@duncit/shell';
import { useFeatureFlag } from '@duncit/app-settings';
import { SUPPORT_FLAGS } from '@duncit/utils';

const PARTNER_FAQS = gql`
  query PartnerFaqs($topic: PartnerFaqTopic) {
    publicPartnerFaqs(topic: $topic) {
      id
      partner_topic
      question
      answer
    }
  }
`;

const topics = (t: Translate) => [
  { value: 'ALL', label: t('partners.common.all') },
  { value: 'VENUE', label: t('partners.common.venue') },
  { value: 'HOST', label: t('partners.common.host') },
  { value: 'PRODUCTS', label: t('partners.page.products') },
];

type Translate = ReturnType<typeof useTranslation>['t'];

/** Topic names read from the same list the filter renders. */
const topicLabel = (t: Translate): Record<string, string> =>
  Object.fromEntries(topics(t).filter((x) => x.value !== 'ALL').map((x) => [x.value, x.label]));

export default function PartnerFaqsPage() {
  const { t } = useTranslation();
  const [topic, setTopic] = useState<ReturnType<typeof topics>[number]['value']>('ALL');
  const [search, setSearch] = useState('');
  // On until the flags say otherwise, so the page never flashes "off" while they load.
  const faqsOn = useFeatureFlag(SUPPORT_FLAGS.FAQ, true);
  const { data, loading, error } = useQuery<any>(PARTNER_FAQS, {
    variables: { topic: topic === 'ALL' ? null : topic },
    fetchPolicy: 'cache-and-network',
    skip: !faqsOn,
  });
  const faqs = data?.publicPartnerFaqs ?? [];
  const filteredFaqs = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return faqs;
    return faqs.filter((faq: any) => `${faq.question} ${faq.answer}`.toLowerCase().includes(query));
  }, [faqs, search]);

  if (!faqsOn) {
    return (
      <Alert severity="info" data-testid="partner-faqs-off">
        {t('partners.page.faqsOff')}
      </Alert>
    );
  }

  return (
    <Stack spacing={2.25} sx={{ width: '100%' }}>
      <Box sx={{ p: 2.5, borderRadius: 2, color: '#fff', background: 'linear-gradient(145deg, #15111c 0%, #2a1926 55%, #111827 100%)' }}>
        <Stack direction="row" spacing={1.5} sx={{
          alignItems: "center"
        }}>
          <Box sx={{ width: 44, height: 44, borderRadius: 1.5, display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,0.14)' }}>
            <HelpOutlineIcon />
          </Box>
          <Box>
            <Typography variant="overline" sx={{ color: 'rgba(255,255,255,0.7)', fontWeight: 900 }}>{t('partners.page.partnerHelp')}</Typography>
            <Typography variant="h4" component="h1" sx={{
              fontWeight: 950
            }}>FAQs</Typography>
            <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.76)', mt: 0.75 }}>{t('partners.page.answersForVenuesHostsAndProduct')}</Typography>
          </Box>
        </Stack>
      </Box>

      <TextField
        fullWidth
        data-testid="partner-faqs-search"
        label={t('partners.page.searchFaqs')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        slotProps={{
          input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }
        }}
      />

      {/* Topic filter chips are toggles: the pressed state is exposed, not just the fill (1.4.1 / 4.1.2). */}
      <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5 }}>
        {topics(t).map((item) => (
          <Chip key={item.value} label={item.label} color={topic === item.value ? 'primary' : 'default'} variant={topic === item.value ? 'filled' : 'outlined'} aria-pressed={topic === item.value} data-testid="partner-faqs-topic" onClick={() => setTopic(item.value)} />
        ))}
      </Stack>

      {loading && !data && <Stack
        sx={{
          alignItems: "center",
          py: 5
        }}><CircularProgress size={24} aria-label={t('shell.a11y.loading')} /></Stack>}
      {error && <Alert severity="error">{error.message}</Alert>}
      {!loading && filteredFaqs.length === 0 && <Alert severity="info" data-testid="partner-faqs-empty">{t('partners.page.noFaqsFoundForThisFilter')}</Alert>}
      <Stack spacing={1.25}>
        {filteredFaqs.map((faq: any) => (
          <Accordion key={faq.id} disableGutters data-testid={`partner-faq-${faq.id}`}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} data-testid={`partner-faq-${faq.id}-question`}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                  alignItems: { xs: 'flex-start', sm: 'center' },
                  width: '100%'
                }}>
                <Typography
                  sx={{
                    fontWeight: 900,
                    flex: 1
                  }}>{faq.question}</Typography>
                <Chip size="small" label={topicLabel(t)[faq.partner_topic] || 'Partner'} />
              </Stack>
            </AccordionSummary>
            <AccordionDetails><Typography
              data-testid={`partner-faq-${faq.id}-answer`}
              sx={{
                color: "text.secondary",
                whiteSpace: 'pre-line'
              }}>{faq.answer}</Typography></AccordionDetails>
          </Accordion>
        ))}
      </Stack>
    </Stack>
  );
}