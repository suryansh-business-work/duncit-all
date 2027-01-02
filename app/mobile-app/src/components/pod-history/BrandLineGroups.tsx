import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { groupLinesByBrand, type BrandedLine } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props<T> {
  lines: readonly T[];
  renderLine: (line: T) => ReactNode;
}

/**
 * A shipment's lines under the brand that sold them.
 * mWeb twin: pages/pod-history-page/BrandLineGroups (rule 27).
 */
export function BrandLineGroups<T extends BrandedLine>({ lines, renderLine }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      {groupLinesByBrand(lines).map((group) => (
        <YStack key={group.key} gap={8}>
          {group.seller ? (
            <Text role="heading" fontSize={12} fontWeight="700" color="$muted">
              {t(group.seller.key, { vars: group.seller.vars })}
            </Text>
          ) : null}
          {group.lines.map(renderLine)}
        </YStack>
      ))}
    </YStack>
  );
}
