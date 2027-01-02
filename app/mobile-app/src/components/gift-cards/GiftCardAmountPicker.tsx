import { Input, Text, XStack } from 'tamagui';

import { Field } from '@/components/Field';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney } from '@/utils/checkout-math';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  denominations: readonly number[];
  min: number;
  max: number;
  currency: string;
  /** The chip currently selected; null while a custom amount is being typed. */
  selected: number | null;
  customText: string;
  /** Range error for the custom amount; null while it is valid or empty. */
  error: string | null;
  onSelect: (amount: number) => void;
  onCustomChange: (text: string) => void;
}

/** The amount step of the buy page: preset chips from Finance > Gift Cards
 * plus a custom amount clamped to the configured bounds (rule 27 twin). */
export function GiftCardAmountPicker({
  denominations,
  min,
  max,
  currency,
  selected,
  customText,
  error,
  onSelect,
  onCustomChange,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const customLabel = t('mweb.giftCards.customAmountLabel');
  const rangeHint = t('mweb.giftCards.amountRangeHint', {
    vars: { min: formatMoney(currency, min), max: formatMoney(currency, max) },
  });

  return (
    <SurfaceCard gap={12}>
      <SectionHeader title={t('mweb.giftCards.amountHeading')} />
      <XStack
        gap={8}
        flexWrap="wrap"
        role="radiogroup"
        aria-label={t('mweb.giftCards.amountHeading')}
      >
        {denominations.map((amount) => {
          const isActive = selected === amount && !customText;
          const label = formatMoney(currency, amount);
          return (
            <XStack
              hitSlop={hitSlopFor(36)}
              key={amount}
              testID={`gift-card-amount-${amount}`}
              role="radio"
              aria-label={label}
              aria-checked={isActive}
              tabIndex={0}
              onPress={() => onSelect(amount)}
              height={36}
              paddingHorizontal={16}
              alignItems="center"
              borderRadius={999}
              backgroundColor={isActive ? '$primary' : '$soft'}
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color={isActive ? '$onPrimary' : '$color'}>
                {label}
              </Text>
            </XStack>
          );
        })}
      </XStack>
      <Field
        label={customLabel}
        hint={rangeHint}
        error={error ?? undefined}
        testID="gift-card-custom-amount"
      >
        <Input
          testID="gift-card-custom-amount-input"
          value={customText}
          onChangeText={onCustomChange}
          placeholder={customLabel}
          placeholderTextColor="$muted"
          keyboardType="numeric"
          aria-label={customLabel}
        />
      </Field>
    </SurfaceCard>
  );
}
