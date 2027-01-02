import { MaterialIcons } from '@expo/vector-icons';
import { XStack } from 'tamagui';
import type { AutoPodLabels, AutoPodRow } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  labels: AutoPodLabels;
  onPress: () => void;
  testID: string;
}

/**
 * "View Potential Earnings" — the calculator icon beside a card's earnings line.
 * The Tamagui twin of `@duncit/auto-pods`' `AutoPodEarningsButton` (rule 27).
 */
export function AutoPodEarningsButton({ labels, onPress, testID }: Readonly<Props>) {
  const { primary } = useThemeColors();
  return (
    <XStack
      testID={testID}
      tabIndex={0}
      role="button"
      aria-label={labels.viewEarningsCta}
      onPress={onPress}
      alignItems="center"
      justifyContent="center"
      width={44}
      height={44}
      borderRadius={999}
      backgroundColor="$primarySoft"
      pressStyle={PRESS_STYLE.inline}
    >
      <MaterialIcons name="calculate" size={22} color={primary} />
    </XStack>
  );
}

/**
 * The queue's `renderEarningsAction` for a whole screen. Every partner screen
 * draws the same control on every row, so the row-to-button mapping — and the
 * testID it carries — is written once here rather than inline per screen.
 */
export function autoPodEarningsRenderer(labels: AutoPodLabels, open: (row: AutoPodRow) => void) {
  return function renderEarningsAction(row: AutoPodRow, dismiss: () => void) {
    return (
      <AutoPodEarningsButton
        labels={labels}
        onPress={() => {
          dismiss();
          open(row);
        }}
        testID={`auto-pod-view-earnings-${row.id}`}
      />
    );
  };
}
