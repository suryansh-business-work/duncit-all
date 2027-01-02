import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { Skeleton } from '@/components/Skeleton';
import { TwoToneHeading } from '@/components/TwoToneHeading';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useFaqs, type FaqItem } from '@/hooks/useLibrary';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { FaqAnswerModal } from './FaqAnswerModal';
import { FaqSearch } from './FaqSearch';
import { FrequentlyAsked } from './FrequentlyAsked';
import { StartConversation } from './StartConversation';
import { SupportMoreWays } from './SupportMoreWays';
import { SupportTopics } from './SupportTopics';
import type { SupportSection } from './supportSections';
import { RefreshScrollView } from '@/components/PullToRefresh';

const TOP_FAQ_COUNT = 6;

/** FAQ-forward help center: hero + debounced search, then (when not searching)
 * the top FAQs and topic list and the remaining support tools, with a
 * Start-a-conversation action pinned to the foot. RN twin of mWeb's SupportHubPage. */
export function SupportHelpCenter() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { groups, isLoading, error } = useFaqs();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<FaqItem | null>(null);
  // Each block goes with its Support flag; on while the flag list loads.
  const faqOn = useFeatureFlag(SUPPORT_FLAGS.FAQ, true);
  const liveOn = useFeatureFlag(SUPPORT_FLAGS.LIVE_CHAT, true);
  const barRoom = useMeasuredHeight();

  const topFaqs = useMemo(() => groups.flatMap((g) => g.faqs).slice(0, TOP_FAQ_COUNT), [groups]);
  const searching = query.trim().length > 0;
  const showLoading = faqOn && !searching && isLoading;
  const showBrowse = faqOn && !searching && !isLoading;

  const startChat = () => navigation.navigate('ChatWithUs');
  const openTopic = () => navigation.navigate('Faqs');
  const openMoreWay = (section: SupportSection) => navigation.navigate(section.route);
  const answerFromModal = () => {
    setSelected(null);
    startChat();
  };

  return (
    <>
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 24,
          paddingBottom: 28 + (liveOn ? barRoom.height : 0),
        }}
      >
        <YStack gap={16}>
          <TwoToneHeading
            testID="support-hero-title"
            lead={t('mweb.supportHub.haveABurningQuestion')}
          />
          {faqOn ? <FaqSearch query={query} onQueryChange={setQuery} onOpen={setSelected} /> : null}
        </YStack>

        {faqOn && error ? (
          <Text role="alert" testID="support-error" fontSize={13} color="$danger">
            We couldn&apos;t load help topics right now.
          </Text>
        ) : null}

        {showLoading ? (
          <YStack testID="support-loading" gap={12}>
            <Skeleton height={140} radius={24} />
            <Skeleton height={180} radius={24} />
          </YStack>
        ) : null}

        {showBrowse ? (
          <>
            <FrequentlyAsked faqs={topFaqs} onOpen={setSelected} />
            <SupportTopics groups={groups} onOpenTopic={openTopic} />
          </>
        ) : null}

        <SupportMoreWays onNavigate={openMoreWay} />
      </RefreshScrollView>
      {liveOn ? <StartConversation onPress={startChat} onLayout={barRoom.onLayout} /> : null}

      <FaqAnswerModal
        faq={selected}
        onClose={() => setSelected(null)}
        onStartChat={answerFromModal}
      />
    </>
  );
}
