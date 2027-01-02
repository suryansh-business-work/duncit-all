import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { Reveal } from '@/animations/Reveal';
import { Accordion } from '@/components/details/Accordion';
import { SectionHeader } from '@/components/SectionHeader';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { withSupportFlag } from '@/components/support/withSupportFlag';
import { FaqFeedback } from '@/components/support/FaqFeedback';
import { HowToBookLink } from '@/components/how-to-book/HowToBookLink';
import { StillNeedHelpDialog } from '@/components/support/StillNeedHelpDialog';
import { useFaqs, type FaqGroup } from '@/hooks/useLibrary';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Keeps only the groups (and their questions) whose question or answer text
 * matches the query — mirrors mWeb's FAQ search. */
function filterFaqGroups(groups: FaqGroup[], query: string): FaqGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((group) => ({
      ...group,
      faqs: group.faqs.filter(
        (faq) => faq.question.toLowerCase().includes(q) || faq.answer.toLowerCase().includes(q),
      ),
    }))
    .filter((group) => group.faqs.length > 0);
}

/** `faqs-group-<superCategoryId>-header`; the uncategorised group is GENERIC. */
function groupHeaderTestId(group: FaqGroup): string {
  const groupId = group.super_category?.id ?? 'GENERIC';
  return `faqs-group-${groupId}-header`;
}

/** FAQs — searchable, grouped questions in collapsible accordions. */
function FaqsContent() {
  const { t } = useTranslation();
  const { groups, isLoading } = useFaqs();
  const { muted } = useThemeColors();
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [helpfulIds, setHelpfulIds] = useState<string[]>([]);
  const [stillNeedHelp, setStillNeedHelp] = useState(false);
  const toggleHelpful = (id: string) =>
    setHelpfulIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const total = groups.reduce((n, g) => n + g.faqs.length, 0);
  const toggleFaq = (id: string) => setOpenId((cur) => (cur === id ? null : id));
  const filteredGroups = useMemo(() => filterFaqGroups(groups, search), [groups, search]);

  if (isLoading && total === 0) {
    return (
      <StackScreen title="FAQs" testID="faqs-screen">
        <DetailSkeleton testID="faqs-loading" />
      </StackScreen>
    );
  }

  if (total === 0) {
    return (
      <StackScreen title="FAQs" testID="faqs-screen">
        <YStack
          flex={1}
          alignItems="center"
          justifyContent="center"
          padding={24}
          paddingHorizontal={spacing.screen}
        >
          <Text testID="faqs-empty" color="$muted">
            No FAQs yet.
          </Text>
        </YStack>
      </StackScreen>
    );
  }

  return (
    <StackScreen title="FAQs" testID="faqs-screen">
      <XStack
        alignItems="center"
        gap={8}
        marginHorizontal={spacing.screen}
        marginTop={16}
        marginBottom={4}
        paddingHorizontal={16}
        height={50}
        borderRadius={999}
        borderWidth={1}
        borderColor="$cardBorder"
        backgroundColor="$surface"
      >
        <MaterialIcons name="search" size={18} color={muted} />
        <Input
          testID="faqs-search"
          aria-label={t('mweb.faqs.searchFaqs')}
          flex={1}
          unstyled
          value={search}
          onChangeText={setSearch}
          placeholder={t('mweb.common.searchQuestionsEGRefundHost')}
          placeholderTextColor="$muted"
          color="$color"
          fontSize={14}
        />
      </XStack>
      {filteredGroups.length === 0 ? (
        <YStack
          flex={1}
          alignItems="center"
          justifyContent="center"
          padding={24}
          paddingHorizontal={spacing.screen}
        >
          <Text testID="faqs-no-match" color="$muted">
            No FAQs match your search.
          </Text>
        </YStack>
      ) : (
        <RefreshScrollView
          contentContainerStyle={{
            padding: 16,
            paddingHorizontal: spacing.screen,
            paddingTop: 12,
            paddingBottom: 24,
          }}
        >
          <YStack marginBottom={16}>
            <HowToBookLink />
          </YStack>
          {filteredGroups.map((group, groupIndex) => (
            <Reveal key={group.super_category?.id ?? 'general'} index={groupIndex}>
              <YStack gap={12} marginBottom={16}>
                <SectionHeader
                  testID={groupHeaderTestId(group)}
                  title={group.super_category?.name ?? 'General'}
                />
                {group.faqs.map((faq) => (
                  <Accordion
                    key={faq.id}
                    title={faq.question}
                    icon="help-outline"
                    open={openId === faq.id}
                    onToggle={() => toggleFaq(faq.id)}
                    testID={`faq-${faq.id}`}
                  >
                    <Text fontSize={14} color="$muted" lineHeight={20}>
                      {faq.answer}
                    </Text>
                    <FaqFeedback
                      faqId={faq.id}
                      helpful={helpfulIds.includes(faq.id)}
                      onToggleHelpful={toggleHelpful}
                      onNotHelpful={() => setStillNeedHelp(true)}
                    />
                  </Accordion>
                ))}
              </YStack>
            </Reveal>
          ))}
        </RefreshScrollView>
      )}
      <StillNeedHelpDialog open={stillNeedHelp} onClose={() => setStillNeedHelp(false)} />
    </StackScreen>
  );
}

export const FaqsScreen = withSupportFlag(FaqsContent, SUPPORT_FLAGS.FAQ, {
  title: () => 'FAQs',
  testID: 'faqs-screen',
});
