import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { appliedCommissionOfferNote } from '@duncit/utils';

import type { PodEarningsProjection } from '@/hooks/usePotentialEarnings';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  projection: PodEarningsProjection;
  money: (rupees: number) => string;
}

/** The commission offer this pod would be created with, and what it adds to the
 * host's earnings. mWeb twin: CommissionOfferNote. */
export function CommissionOfferNote({ projection, money }: Readonly<Props>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  const note = appliedCommissionOfferNote(projection, t, money);
  if (!note) return null;
  return (
    <XStack
      testID="price-panel-commission-offer"
      gap={8}
      alignItems="flex-start"
      backgroundColor="$successSoft"
      borderRadius={14}
      padding={12}
    >
      <MaterialIcons name="celebration" size={16} color={success} />
      <Text flex={1} fontSize={13} fontWeight="600" color="$color">
        {note}
      </Text>
    </XStack>
  );
}
