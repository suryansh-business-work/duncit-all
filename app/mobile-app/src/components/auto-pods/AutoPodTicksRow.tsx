import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { autoPodTicks, type AutoPodLabels, type AutoPodRow } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  row: Pick<AutoPodRow, 'venue_claim' | 'host_claim' | 'club_claim' | 'pod_mode'>;
  labels: AutoPodLabels;
}

/**
 * The enrolments an Auto Pod needs, listed in order with whether each partner
 * has enrolled yet. The Tamagui twin of `@duncit/auto-pods`' `AutoPodTicks`
 * (rule 27), driven by the same `autoPodTicks()` derivation so the two surfaces
 * cannot disagree about who has enrolled.
 */
export function AutoPodTicksRow({ row, labels }: Readonly<Props>) {
  const { success, muted } = useThemeColors();

  return (
    <YStack gap={8}>
      {autoPodTicks(row).map((tick) => {
        const label = labels.tick(tick.role);
        const state = tick.done ? labels.tickDone : labels.tickPending;
        return (
          <XStack
            key={tick.role}
            testID={`auto-pod-tick-${tick.role}`}
            aria-label={`${label} — ${state}`}
            alignItems="center"
            gap={8}
          >
            <MaterialIcons
              name={tick.done ? 'check-circle' : 'radio-button-unchecked'}
              size={20}
              color={tick.done ? success : muted}
            />
            <Text flex={1} fontSize={14} color="$color">
              {label}
            </Text>
            <Text fontSize={14} color="$muted">
              {state}
            </Text>
          </XStack>
        );
      })}
    </YStack>
  );
}
