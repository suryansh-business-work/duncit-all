import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';

export type PodsWhen = 'upcoming' | 'past';

/** Upcoming / Past, each with how many. mWeb twin: profile-tabs/ProfilePodPills. */
export function ProfilePodPills({
  value,
  upcoming,
  past,
  onChange,
}: Readonly<{
  value: PodsWhen;
  upcoming: number;
  past: number;
  onChange: (when: PodsWhen) => void;
}>) {
  const { t } = useTranslation();
  const pills: { key: PodsWhen; label: string }[] = [
    { key: 'upcoming', label: t('mweb.profile.upcomingCount', { count: upcoming }) },
    { key: 'past', label: t('mweb.profile.pastCount', { count: past }) },
  ];
  return (
    <XStack gap={12}>
      {pills.map((pill) => {
        const selected = value === pill.key;
        return (
          <XStack
            key={pill.key}
            testID={`profile-pods-pill-${pill.key}`}
            role="button"
            aria-label={pill.label}
            aria-pressed={selected}
            tabIndex={0}
            onPress={() => onChange(pill.key)}
            height={36}
            paddingHorizontal={16}
            borderRadius={18}
            alignItems="center"
            hitSlop={6}
            backgroundColor={selected ? '$color' : '$soft'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={13} fontWeight="700" color={selected ? '$background' : '$muted'}>
              {pill.label}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
