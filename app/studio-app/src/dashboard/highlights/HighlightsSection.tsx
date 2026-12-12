import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

/** "At a glance": the titled block every studio's figures sit in. */
export function HighlightsSection({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useStudioCopy();
  return (
    <YStack gap={12} testID="studio-highlights">
      <SectionHeader title={t('studioApp.dashboard.highlights')} />
      {children}
    </YStack>
  );
}
