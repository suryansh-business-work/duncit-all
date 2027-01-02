import { Text, XStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

export type ProfileTab = 'posts' | 'joined' | 'hosted';

interface Props {
  value: ProfileTab;
  onChange: (tab: ProfileTab) => void;
  /** Whether the third tab (the pods this person hosts) exists at all. */
  isHost: boolean;
  /** Own profile says "My Pods"; somebody else's says "Their Pods". */
  isOwner: boolean;
}

/**
 * The strip over a profile's content: Posts, Joined Pods and — for a host —
 * the pods they run. Twin of mWeb's `ProfileTabs` (rule 27); native has no URL
 * to hold the selection, so the screen keeps it in state.
 */
export function ProfileTabs({ value, onChange, isHost, isOwner }: Readonly<Props>) {
  const { t } = useTranslation();
  const tabs: { key: ProfileTab; label: string }[] = [
    { key: 'posts', label: t('mweb.profile.tabPosts') },
    { key: 'joined', label: t('mweb.podHistory.joinedPods') },
  ];
  if (isHost) {
    tabs.push({
      key: 'hosted',
      label: isOwner ? t('mweb.profile.tabMyPods') : t('mweb.profile.tabTheirPods'),
    });
  }
  return (
    <XStack
      backgroundColor="$surface"
      borderBottomWidth={1}
      borderColor="$borderColor"
      role="tablist"
      aria-label={t('mweb.profile.profileSections')}
    >
      {tabs.map((tab) => {
        const selected = value === tab.key;
        return (
          <XStack
            key={tab.key}
            testID={`profile-tab-${tab.key}`}
            role="tab"
            aria-selected={selected}
            tabIndex={0}
            onPress={() => onChange(tab.key)}
            flex={1}
            flexBasis={0}
            height={48}
            paddingHorizontal={8}
            alignItems="center"
            justifyContent="center"
            borderBottomWidth={2}
            borderColor={selected ? '$primary' : 'transparent'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text
              fontSize={13.5}
              fontWeight="700"
              color={selected ? '$color' : '$muted'}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
