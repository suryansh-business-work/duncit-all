import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';
import type { PartnerStudioMode, StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import type { StudioTabParamList } from '@studio/navigation/tabs';
import { studioEntry, useStudioAppMenu } from '@studio/studio/useStudioAppMenu';
import type { StudioVariant } from '@studio/variant/studioVariants';

import { AttentionCard, type AttentionItem } from './AttentionCard';
import { HIGHLIGHTS } from './highlights';
import { QuickActions, quickActions } from './QuickActions';

type Navigation = NativeStackNavigationProp<StudioStackParamList & StudioTabParamList>;

/**
 * A studio's home, below the greeting: what is waiting on the partner, the
 * everyday actions, the studio's figures at a glance, and the complete
 * dashboard and every option one tap away. Nothing here is new data: each
 * figure is the member app's own card or query.
 */
export function StudioDashboardBody({
  studio,
  mode,
}: Readonly<{ studio: StudioVariant; mode: PartnerStudioMode }>) {
  const { t } = useStudioCopy();
  const navigation = useNavigation<Navigation>();
  const menu = useStudioAppMenu(mode);
  const emailGate = useStudioEmailGate();
  const Highlights = HIGHLIGHTS[studio.id];
  const fullDashboard = studio.fullDashboard;

  // The same "verify your email first" gate the Studio menu applies to every option.
  const open = (item: StudioOptionItem) =>
    emailGate.guard(mode, () => menu.open(studioEntry(mode, item)));
  const waiting: AttentionItem[] = menu.items
    .map((item) => ({ item, count: menu.countFor(item, mode) }))
    .filter((entry) => entry.count > 0);

  return (
    <>
      <AttentionCard waiting={waiting} onOpen={open} />
      <QuickActions actions={quickActions(menu.items, studio.quickActions)} onOpen={open} />
      <Highlights />
      <YStack gap={12}>
        {fullDashboard ? (
          <SectionHeader
            title={t('studioApp.dashboard.fullDashboard')}
            actionLabel={t('studioApp.dashboard.open')}
            onAction={() => navigation.navigate(fullDashboard)}
            testID="studio-dashboard-full"
            actionTestID="studio-dashboard-full-open"
          />
        ) : null}
        <SectionHeader
          title={t('studioApp.dashboard.allOptions')}
          actionLabel={t('studioApp.dashboard.open')}
          onAction={() => navigation.navigate('StudioTab')}
          testID="studio-dashboard-options"
          actionTestID="studio-dashboard-options-open"
        />
      </YStack>
      {emailGate.dialog}
    </>
  );
}
