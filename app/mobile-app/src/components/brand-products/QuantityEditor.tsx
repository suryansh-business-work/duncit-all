import { useState } from 'react';
import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { LabeledInput } from '@/components/LabeledInput';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import { toDigits } from '@duncit/regex';

interface Props {
  product: BrandProduct;
  disabled: boolean;
  onSave: (quantity: number) => void;
}

/** The listing's stock, edited in place. Mount it keyed by the saved count, so a fresh answer replaces what was typed. */
export function QuantityEditor({ product, disabled, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [value, setValue] = useState(String(product.inventory_count));
  const update = t('partners.listProductsPage.updateQuantity');
  return (
    <XStack alignItems="flex-end" gap={8}>
      <YStack width={120}>
        <LabeledInput
          testID={`product-quantity-${product.id}`}
          label={t('partners.listProductsPage.quantity')}
          value={value}
          onChangeText={(text) => setValue(toDigits(text))}
          keyboardType="number-pad"
          disabled={disabled}
        />
      </YStack>
      <DuncitButton
        label={update}
        accessibilityLabel={`${update}, ${product.product_name}`}
        variant="outline"
        disabled={disabled}
        testID={`product-quantity-${product.id}-save`}
        onPress={() => onSave(Number(value))}
      />
    </XStack>
  );
}
