import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { DISABLED_OPACITY, PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface StepProps {
  testID: string;
  icon: 'add' | 'remove';
  label: string;
  enabled: boolean;
  onPress: () => void;
}

function Step({ testID, icon, label, enabled, onPress }: Readonly<StepProps>) {
  const { color: ink } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={!enabled}
      disabled={!enabled}
      onPress={enabled ? onPress : undefined}
      width={40}
      height={44}
      alignItems="center"
      justifyContent="center"
      opacity={enabled ? 1 : DISABLED_OPACITY}
      pressStyle={enabled ? PRESS_STYLE.control : undefined}
    >
      <MaterialIcons name={icon} size={20} color={ink} />
    </XStack>
  );
}

interface Props {
  quantity: number;
  canLess: boolean;
  canMore: boolean;
  onChange: (quantity: number) => void;
}

/** "− 1 +": how many to add. It picks a number and touches no cart. */
export function QuantityStepper({ quantity, canLess, canMore, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <XStack
      role="group"
      aria-label={t('mweb.productDetailPage.quantity')}
      alignItems="center"
      height={52}
      paddingHorizontal={4}
      borderRadius={14}
      borderWidth={1}
      borderColor="$borderColor"
    >
      <Step
        testID="product-qty-less"
        icon="remove"
        label={t('mweb.productDetailPage.quantityLess')}
        enabled={canLess}
        onPress={() => onChange(quantity - 1)}
      />
      <Text
        testID="product-qty"
        aria-live="polite"
        minWidth={20}
        textAlign="center"
        fontSize={15}
        fontWeight="700"
        color="$color"
      >
        {quantity}
      </Text>
      <Step
        testID="product-qty-more"
        icon="add"
        label={t('mweb.productDetailPage.quantityMore')}
        enabled={canMore}
        onPress={() => onChange(quantity + 1)}
      />
    </XStack>
  );
}
