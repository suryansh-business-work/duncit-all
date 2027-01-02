import { useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { TutorialFilters } from '@duncit/utils';

import { SearchPill } from '@/components/pod-list/SearchPill';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialTopic } from '@/hooks/useTutorialFeed';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  filters: TutorialFilters;
  topics: readonly TutorialTopic[];
  searchOpen: boolean;
  onChange: (next: Partial<TutorialFilters>) => void;
}

function TopicChip({
  label,
  selected,
  testID,
  onPress,
}: Readonly<{ label: string; selected: boolean; testID: string; onPress: () => void }>) {
  return (
    <XStack
      hitSlop={hitSlopFor(36)}
      testID={testID}
      role="button"
      aria-pressed={selected}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      height={36}
      paddingHorizontal={14}
      borderRadius={999}
      alignItems="center"
      borderWidth={1}
      borderColor={selected ? '$primary' : '$borderColor'}
      backgroundColor={selected ? '$primary' : '$surface'}
    >
      <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

/** The search box, mounted only while it is open — so closing it drops what was typed. */
function TutorialSearch({
  search,
  onSearch,
}: Readonly<{ search: string; onSearch: (next: string) => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [text, setText] = useState(search);
  const debounced = useDebouncedValue(text.trim());

  // Only the typed text drives this; a filter change from elsewhere is synced below.
  const latest = useRef({ search, onSearch });
  latest.current = { search, onSearch };
  useEffect(() => {
    if (debounced !== latest.current.search) latest.current.onSearch(debounced);
  }, [debounced]);
  // A filter set elsewhere fills the box; the box's own text coming back does not,
  // or the space typed between two words would be trimmed away.
  useEffect(() => {
    setText((typed) => (typed.trim() === search ? typed : search));
  }, [search]);

  return (
    <XStack marginHorizontal={spacing.screen} alignItems="center" gap={8}>
      <SearchPill
        testID="tutorials-search"
        ariaLabel={t('mweb.tutorials.searchLabel')}
        placeholder={t('mweb.tutorials.searchPlaceholder')}
        value={text}
        onChangeText={setText}
        autoFocus
      />
      {text ? (
        <XStack
          testID="tutorials-search-clear"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.tutorials.clearSearch')}
          onPress={() => setText('')}
          pressStyle={PRESS_STYLE.ghost}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="close" size={18} color={muted} />
        </XStack>
      ) : null}
    </XStack>
  );
}

/** Search, while it is open, and the topics — everything else is for the video. mWeb twin: LearningsToolbar. */
export function TutorialToolbar({ filters, topics, searchOpen, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const showTopics = topics.length > 0 || filters.topic !== '';
  if (!searchOpen && !showTopics) return null;
  return (
    <YStack gap={12} paddingTop={4} paddingBottom={12}>
      {searchOpen ? (
        <TutorialSearch search={filters.search} onSearch={(search) => onChange({ search })} />
      ) : null}
      {showTopics ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, paddingHorizontal: spacing.screen }}
        >
          <XStack gap={8} role="group" aria-label={t('mweb.tutorials.topicsLabel')}>
            <TopicChip
              label={t('mweb.tutorials.allTopics')}
              selected={!filters.topic}
              testID="tutorials-topic-all"
              onPress={() => onChange({ topic: '' })}
            />
            {topics.map((topic) => (
              <TopicChip
                key={topic.id}
                label={topic.label}
                selected={filters.topic === topic.key}
                testID={`tutorials-topic-${topic.key}`}
                onPress={() => onChange({ topic: topic.key })}
              />
            ))}
          </XStack>
        </ScrollView>
      ) : null}
    </YStack>
  );
}
