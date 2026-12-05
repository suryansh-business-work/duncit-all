import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Skeleton, Stack } from '@mui/material';
import { SUPPORT_FLAGS, supportFlagReader, visibleSupportSections } from '@duncit/utils';
import SupportShell from './SupportShell';
import SupportSectionCard from './SupportSectionCard';
import FaqSearch from './FaqSearch';
import FrequentlyAsked from './FrequentlyAsked';
import SupportTopics from './SupportTopics';
import StartConversation from './StartConversation';
import FaqAnswerDialog from './FaqAnswerDialog';
import { SUPPORT_SECTIONS } from './sections';
import { PUBLIC_FAQ_GROUPS, type FaqGroup, type FaqItem } from './faqQueries';
import { useTranslation } from '../../i18n/useTranslation';
import TwoToneHeading from '../../components/TwoToneHeading';
import SectionHeader from '../../components/SectionHeader';
import { usePublicFeatureFlags } from '../../hooks/useFeatureFlag';

const TOP_FAQ_COUNT = 6;
const MORE_WAYS = SUPPORT_SECTIONS.filter((section) => section.key !== 'live');

export default function SupportHubPage() {
  const { t } = useTranslation();
  const isOn = supportFlagReader(usePublicFeatureFlags());
  const faqOn = isOn(SUPPORT_FLAGS.FAQ);
  const { data, loading, error } = useQuery<any>(PUBLIC_FAQ_GROUPS, { fetchPolicy: 'cache-and-network', skip: !faqOn });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<FaqItem | null>(null);

  const groups: FaqGroup[] = data?.publicFaqGroups ?? [];
  const topFaqs = useMemo(() => groups.flatMap((g) => g.faqs).slice(0, TOP_FAQ_COUNT), [groups]);
  const searching = query.trim().length > 0;

  return (
    <SupportShell title={t('mweb.support.support')} backTo="/">
      <Stack data-testid="support-hub-page" spacing={3}>
        <Stack spacing={2}>
          {/* eslint-disable-next-line jsx-a11y/heading-has-content -- false positive: TwoToneHeading renders its lead prop as the heading text */}
          <TwoToneHeading
            lead={t('mweb.supportHub.haveABurningQuestion')}
            component="h2"
            testId="support-hero-title"
          />
          {faqOn && <FaqSearch query={query} onQueryChange={setQuery} onOpen={setSelected} />}
        </Stack>

        {error && <Alert data-testid="support-error" severity="error">{error.message}</Alert>}

        {faqOn && !searching && loading && (
          <Stack data-testid="support-loading" spacing={1.5} role="progressbar" aria-busy aria-label={t('mweb.a11y.loading')}>
            <Skeleton variant="rounded" height={140} sx={{ borderRadius: '24px' }} />
            <Skeleton variant="rounded" height={180} sx={{ borderRadius: '24px' }} />
          </Stack>
        )}

        {faqOn && !searching && !loading && (
          <>
            <FrequentlyAsked faqs={topFaqs} onOpen={setSelected} />
            <SupportTopics groups={groups} />
          </>
        )}

        {isOn(SUPPORT_FLAGS.LIVE_CHAT) && <StartConversation />}

        <Stack spacing={1.5}>
          <SectionHeader testId="support-more-ways-header" title={t('mweb.supportHub.moreWaysToReachUs')} />
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {visibleSupportSections(MORE_WAYS, isOn).map((section) => (
              <SupportSectionCard key={section.key} section={section} />
            ))}
          </Box>
        </Stack>
      </Stack>

      <FaqAnswerDialog faq={selected} onClose={() => setSelected(null)} />
    </SupportShell>
  );
}
