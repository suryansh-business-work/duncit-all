import { useState } from 'react';
import { AppImage } from '@/components/AppImage';

import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { followButtonLabelKey, readFollowStatus } from '@duncit/utils';

import { FeedList } from '@/components/FeedList';
import { FollowStatusButton } from '@/components/FollowStatusButton';
import { StackScreen } from '@/components/StackScreen';
import { useFollowList, type FollowListPerson, type FollowTab } from '@/hooks/useFollowList';
import { useMe } from '@/hooks/useMe';
import type { RootStackParamList } from '@/navigation/types';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

const TABS: FollowTab[] = ['followers', 'following'];
const TAB_LABELS: Record<FollowTab, string> = { followers: 'Followers', following: 'Following' };

interface RowProps {
  person: FollowListPerson;
  isSelf: boolean;
  busy: boolean;
  onToggle: () => void;
  onOpen: () => void;
}

/** One person in the follow list — avatar, name, @handle and a follow toggle. */
function FollowRow({ person, isSelf, busy, onToggle, onOpen }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const initial = (person.full_name?.[0] ?? person.first_name?.[0] ?? '?').toUpperCase();
  // Three states, read off the row the server sent — never the boolean alone,
  // which cannot tell a pending ask from nothing.
  const status = readFollowStatus(person);
  return (
    <XStack
      testID={`follow-row-${person.user_id}`}
      alignItems="center"
      gap={12}
      paddingHorizontal={spacing.md}
      paddingVertical={12}
      borderRadius={16}
      backgroundColor="$surface"
    >
      <XStack
        testID={`follow-open-${person.user_id}`}
        role="button"
        tabIndex={0}
        aria-label={`Open ${person.full_name ?? 'profile'}`}
        onPress={onOpen}
        alignItems="center"
        gap={12}
        flex={1}
        pressStyle={PRESS_STYLE.control}
      >
        {person.profile_photo ? (
          <AppImage
            source={{ uri: person.profile_photo }}
            style={{ width: 44, height: 44, borderRadius: 22 }}
          />
        ) : (
          <YStack
            width={44}
            height={44}
            borderRadius={22}
            backgroundColor="$primary"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize={16} fontWeight="600" color="$onPrimary">
              {initial}
            </Text>
          </YStack>
        )}
        <YStack flex={1}>
          <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
            {person.full_name || person.first_name || 'Duncit user'}
          </Text>
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            @{person.username}
          </Text>
        </YStack>
      </XStack>
      {isSelf ? null : (
        <FollowStatusButton
          testID={`follow-toggle-${person.user_id}`}
          status={status}
          label={t(followButtonLabelKey(status, person.follows_viewer))}
          busy={busy}
          onPress={onToggle}
        />
      )}
    </XStack>
  );
}

/** Followers / Following list for a profile (bug 9). Opens from the
 * followers/following counts; rows deep-link to each person's public profile. */
export function FollowListScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Follow'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [tab, setTab] = useState<FollowTab>(params.tab);
  const { people, isLoading, busyId, toggle } = useFollowList(params.userId, tab);
  const myId = useMe().data?.me?.user_id;

  return (
    <StackScreen title={t('mweb.followList.connections')} testID="follow-list-screen">
      <XStack
        testID="follow-tabs"
        role="tablist"
        gap={8}
        paddingHorizontal={spacing.screen}
        paddingTop={8}
        paddingBottom={4}
      >
        {TABS.map((value) => {
          const selected = tab === value;
          return (
            <XStack
              hitSlop={hitSlopFor(40)}
              key={value}
              testID={`follow-tab-${value}`}
              role="tab"
              aria-selected={selected}
              tabIndex={0}
              onPress={() => setTab(value)}
              flex={1}
              height={40}
              alignItems="center"
              justifyContent="center"
              borderRadius={999}
              backgroundColor={selected ? '$primary' : '$surface'}
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {TAB_LABELS[value]}
              </Text>
            </XStack>
          );
        })}
      </XStack>
      <FeedList
        testID="follow-list"
        isLoading={isLoading}
        isEmpty={people.length === 0}
        emptyText={tab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
        data={people}
        keyExtractor={(person) => person.user_id}
        renderItem={(person) => (
          <FollowRow
            person={person}
            isSelf={person.user_id === myId}
            busy={busyId === person.user_id}
            onToggle={() => {
              toggle(person);
            }}
            onOpen={() => navigation.navigate('PublicProfile', { userId: person.user_id })}
          />
        )}
      />
    </StackScreen>
  );
}
