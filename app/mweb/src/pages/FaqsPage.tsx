import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { SUPPORT_FLAGS } from '@duncit/utils';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Chip,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '../i18n/useTranslation';
import SupportShell from './support-hub/SupportShell';
import FaqFeedback from './support-hub/FaqFeedback';
import StillNeedHelpDialog from './support-hub/StillNeedHelpDialog';
import SupportFeatureOff from './support-hub/SupportFeatureOff';
import { PUBLIC_FAQS } from './support-hub/faqQueries';
import { useFeatureFlag } from '../hooks/useFeatureFlag';
import GroupLabel from '../components/GroupLabel';
import SectionHeader from '../components/SectionHeader';
import HowToBookLink from '../components/how-to-book/HowToBookLink';
import { RISE_CHILDREN_SX } from '../components/motion/riseChildren';

/** A filter chip: surface pill at rest, the green primary pill when chosen. */
function chipSx(selected: boolean) {
  return {
    height: 36,
    px: 1,
    flexShrink: 0,
    ...(selected ? {} : { bgcolor: 'background.paper' }),
  };
}

export default function FaqsPage() {
  const { t } = useTranslation();
  const faqOn = useFeatureFlag(SUPPORT_FLAGS.FAQ, true);
  const { data, loading, error } = useQuery<any>(PUBLIC_FAQS, { fetchPolicy: 'cache-and-network', skip: !faqOn });
  const [params] = useSearchParams();
  const [activeSuper, setActiveSuper] = useState<string>(params.get('cat') ?? 'ALL');
  const [search, setSearch] = useState('');
  const [helpfulIds, setHelpfulIds] = useState<string[]>([]);
  const [stillNeedHelp, setStillNeedHelp] = useState(false);
  const toggleHelpful = (id: string) =>
    setHelpfulIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const groups: any[] = data?.publicFaqGroups ?? [];

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups
      .filter((g) => activeSuper === 'ALL' || (g.super_category?.id ?? 'GENERIC') === activeSuper)
      .map((g) => ({
        ...g,
        faqs: q
          ? g.faqs.filter(
              (f: any) =>
                f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q)
            )
          : g.faqs,
      }))
      .filter((g) => g.faqs.length > 0);
  }, [groups, activeSuper, search]);

  if (!faqOn) {
    return (
      <SupportShell title={t('mweb.meta.faqs.title')}>
        <SupportFeatureOff />
      </SupportShell>
    );
  }

  return (
    <SupportShell title={t('mweb.meta.faqs.title')}>
      <Stack spacing={2.5} data-testid="faqs-screen">
        <TextField
          fullWidth
          size="small"
          data-testid="faqs-search-field"
          placeholder={t('mweb.common.searchQuestionsEGRefundHost')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{
            '& .MuiOutlinedInput-root': { borderRadius: 999, bgcolor: 'background.paper', minHeight: 50 },
            '& .MuiOutlinedInput-root fieldset': { borderColor: 'var(--duncit-card-border)' },
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
            htmlInput: {
              'data-testid': 'faqs-search',
              'aria-label': t('mweb.faqs.searchFaqs'),
            },
          }}
        />

        <HowToBookLink />

        {groups.length > 0 && (
          <Stack spacing={1}>
            <GroupLabel testId="faqs-topics-header" title={t('mweb.supportHub.topics')} />
            <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5, '&::-webkit-scrollbar': { display: 'none' } }}>
              <Chip
                data-testid="faqs-filter-all"
                label={t('mweb.common.all')}
                color={activeSuper === 'ALL' ? 'primary' : 'default'}
                aria-pressed={activeSuper === 'ALL'}
                onClick={() => setActiveSuper('ALL')}
                sx={chipSx(activeSuper === 'ALL')}
              />
              {groups.map((g) => {
                const id = g.super_category?.id ?? 'GENERIC';
                const label = g.super_category?.name ?? 'General';
                return (
                  <Chip
                    key={id}
                    data-testid={`faqs-filter-${id}`}
                    label={label}
                    color={activeSuper === id ? 'primary' : 'default'}
                    aria-pressed={activeSuper === id}
                    onClick={() => setActiveSuper(id)}
                    sx={chipSx(activeSuper === id)}
                  />
                );
              })}
            </Stack>
          </Stack>
        )}

        {loading && (
          <Stack spacing={1.5} data-testid="faqs-loading" role="progressbar" aria-busy aria-label={t('mweb.a11y.loading')}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rounded" height={64} sx={{ borderRadius: '24px' }} />
            ))}
          </Stack>
        )}

        {error && <Alert severity="error" data-testid="faqs-error">{error.message}</Alert>}

        {!loading && filteredGroups.length === 0 && (
          <Alert severity="info" data-testid="faqs-no-match">{t('mweb.faqsPage.noFaqsMatchYourSearch')}</Alert>
        )}

        {filteredGroups.map((g) => {
          const groupId = g.super_category?.id ?? 'GENERIC';
          return (
          <Stack key={groupId} spacing={1.5}>
            <SectionHeader testId={`faqs-group-${groupId}-header`} title={g.super_category?.name ?? 'General'} />
            <Stack spacing={1} sx={RISE_CHILDREN_SX}>
              {g.faqs.map((f: any) => (
                <Accordion
                  key={f.id}
                  data-testid={`faq-${f.id}`}
                  disableGutters
                  elevation={0}
                  sx={{ overflow: 'hidden' }}
                >
                  <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2, minHeight: 56 }}>
                    <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                      {f.question}
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 2, pb: 2 }}>
                    <Typography
                      variant="body2"
                      sx={{
                        color: "text.secondary",
                        whiteSpace: 'pre-wrap'
                      }}>
                      {f.answer}
                    </Typography>
                    <FaqFeedback
                      faqId={f.id}
                      helpful={helpfulIds.includes(f.id)}
                      onToggleHelpful={toggleHelpful}
                      onNotHelpful={() => setStillNeedHelp(true)}
                    />
                  </AccordionDetails>
                </Accordion>
              ))}
            </Stack>
          </Stack>
          );
        })}
      </Stack>
      <StillNeedHelpDialog open={stillNeedHelp} onClose={() => setStillNeedHelp(false)} />
    </SupportShell>
  );
}
