import { useState } from 'react';
import { YStack } from 'tamagui';
import { publicPageTiles, type PublicPageInsights } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ActionRow } from '@/components/host-manage/ActionRow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PublicPageStatsPanel } from './PublicPageStatsPanel';

interface Props {
  insights: PublicPageInsights;
  days: number;
  onDaysChange: (days: number) => void;
  refreshing: boolean;
}

/** The two numbers the row shows before it is opened. */
const SUMMARY_KEYS = ['clicks', 'paid'];

/**
 * "Page tracking" as one row: the numbers open in their own sheet. mWeb twin:
 * @duncit/public-page PageTrackingRow (same testIDs).
 */
export function PageTrackingRow({ insights, days, onDaysChange, refreshing }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [open, setOpen] = useState(false);
  const summary = publicPageTiles(insights)
    .filter((tile) => SUMMARY_KEYS.includes(tile.key))
    .map((tile) => `${t(tile.labelKey)} ${tile.value}`)
    .join(' · ');

  return (
    <>
      <ActionRow
        testID="public-page-tracking"
        icon="insights"
        label={t('publicPage.stats.title')}
        detail={summary}
        tint={accent}
        onPress={() => setOpen(true)}
      />
      <DuncitDialog
        testID="public-page-tracking-sheet"
        open={open}
        onClose={() => setOpen(false)}
        closeLabel={t('mweb.common.close')}
        title={t('publicPage.stats.title')}
      >
        <YStack padding={16}>
          <PublicPageStatsPanel
            insights={insights}
            days={days}
            onDaysChange={onDaysChange}
            refreshing={refreshing}
          />
        </YStack>
      </DuncitDialog>
    </>
  );
}
