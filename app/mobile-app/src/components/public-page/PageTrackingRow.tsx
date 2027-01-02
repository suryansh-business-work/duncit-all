import { useState } from 'react';
import { Modal } from 'react-native';
import { ScrollView } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { publicPageSummary, type PublicPageInsights } from '@duncit/utils';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { StackScreen } from '@/components/StackScreen';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PublicPageStatsPanel } from './PublicPageStatsPanel';

interface Props {
  insights: PublicPageInsights;
  days: number;
  onDaysChange: (days: number) => void;
  refreshing: boolean;
}

/**
 * "Page tracking" as one row: the numbers open on their own full screen. mWeb
 * twin: @duncit/public-page PageTrackingRow (same testIDs).
 */
export function PageTrackingRow({ insights, days, onDaysChange, refreshing }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <ActionRow
        testID="public-page-tracking"
        icon="insights"
        label={t('publicPage.stats.title')}
        detail={t('publicPage.stats.summary', { vars: publicPageSummary(insights) })}
        tint={accent}
        onPress={() => setOpen(true)}
      />
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <ModalThemeScope>
          <StackScreen
            title={t('publicPage.stats.title')}
            testID="public-page-tracking-sheet"
            onBack={close}
          >
            <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingTop: 8 }}>
              <PublicPageStatsPanel
                insights={insights}
                days={days}
                onDaysChange={onDaysChange}
                refreshing={refreshing}
              />
            </ScrollView>
          </StackScreen>
        </ModalThemeScope>
      </Modal>
    </>
  );
}
