import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { PipelineView } from '../pipeline/useCountingPipeline';

type Counts = Pick<PipelineView['totals'], 'in' | 'out'>;

/** What the walk-through says next, from what was counted since it began. */
export function doorTestKey(counted: Counts): string {
  if (counted.in > 0 && counted.out > 0) return 'venueSmartCameras.runtime.test.works';
  if (counted.in > 0) return 'venueSmartCameras.runtime.test.walkOut';
  if (counted.out > 0) return 'venueSmartCameras.runtime.test.wrongWay';
  return 'venueSmartCameras.runtime.test.walkIn';
}

/**
 * "Test the line", on the phone that counts: walk in, then out, and see the
 * count move. It only watches the running counts, so the walks are counted
 * like any visitor's (and it says so).
 */
export function DoorTest({ totals }: Readonly<{ totals: Counts }>) {
  const { t } = useStudioCopy();
  const [from, setFrom] = useState<Counts | null>(null);
  if (!from) {
    return (
      <DuncitButton
        testID="venue-smart-door-test"
        label={t('venueSmartCameras.runtime.test.start')}
        variant="soft"
        tone="neutral"
        fullWidth
        onPress={() => setFrom({ in: totals.in, out: totals.out })}
      />
    );
  }
  const counted = { in: totals.in - from.in, out: totals.out - from.out };
  return (
    <YStack gap={8}>
      <Text
        testID="venue-smart-door-test-step"
        role="status"
        aria-live="polite"
        fontSize={16}
        fontWeight="700"
        color="$color"
        textAlign="center"
      >
        {t(doorTestKey(counted))}
      </Text>
      <Text testID="venue-smart-door-test-counts" fontSize={14} color="$color" textAlign="center">
        {t('venueSmartCameras.runtime.test.counts', { vars: counted })}
      </Text>
      <Text fontSize={12} color="$muted" textAlign="center">
        {t('venueSmartCameras.runtime.test.note')}
      </Text>
      <DuncitButton
        testID="venue-smart-door-test-end"
        label={t('venueSmartCameras.runtime.test.end')}
        variant="outline"
        fullWidth
        onPress={() => setFrom(null)}
      />
    </YStack>
  );
}
