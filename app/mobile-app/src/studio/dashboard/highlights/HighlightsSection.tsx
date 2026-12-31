import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import type { DashboardVenue } from '@/hooks/useStudioDashboards';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { StudioEarnings } from '../earnings/useStudioEarnings';
import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';

/** What every studio's figures are drawn from: the dashboard's period and its earnings answer. */
export interface HighlightsProps {
  window: DashboardWindow;
  earnings: StudioEarnings | null;
  /** Venue Studio's picked venue; null in the other apps and before the list arrives. */
  venue: DashboardVenue | null;
}

/** "Key numbers": the titled block every studio's figures sit in, two to a row. */
export function HighlightsSection({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useStudioCopy();
  return (
    <YStack gap={12} testID="studio-highlights">
      <SectionHeader title={t('studioApp.dashboard.keyNumbers')} />
      {children}
    </YStack>
  );
}
