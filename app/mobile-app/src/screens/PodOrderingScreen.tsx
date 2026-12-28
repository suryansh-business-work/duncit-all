import { podOrderingSections } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

/** What decides the order of pods, clubs and Pod Shop products. mWeb twin: PodOrderingPage. */
export function PodOrderingScreen() {
  const { t } = useTranslation();
  return (
    <StackScreen title={t('mweb.podOrdering.title')} testID="pod-ordering-screen">
      <RefreshScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
        <Text fontSize={15} color="$muted">
          {t('mweb.podOrdering.intro')}
        </Text>
        {podOrderingSections(t).map((section) => (
          <SurfaceCard key={section.key} testID={`pod-ordering-${section.key}`} gap={8}>
            <Text role="heading" fontSize={16} fontWeight="600" color="$color">
              {section.title}
            </Text>
            {section.points.map((point, index) => (
              <XStack key={point} gap={8}>
                <YStack width={18}>
                  <Text fontSize={14} color="$muted">{`${index + 1}.`}</Text>
                </YStack>
                <Text flex={1} fontSize={14} color="$color">
                  {point}
                </Text>
              </XStack>
            ))}
          </SurfaceCard>
        ))}
      </RefreshScrollView>
    </StackScreen>
  );
}
