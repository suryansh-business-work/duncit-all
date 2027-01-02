import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { ProductAnalytics } from './ProductAnalytics';
import { ProductReviews } from './ProductReviews';

const ROWS = [
  {
    id: 'analytics',
    icon: 'bar-chart',
    title: 'partners.listProductsPage.analytics',
    hint: 'partners.listProductsPage.analyticsHint',
    Panel: ProductAnalytics,
  },
  {
    id: 'reviews',
    icon: 'rate-review',
    title: 'partners.listProductsPage.ratingsAndReviews',
    hint: null,
    Panel: ProductReviews,
  },
] as const;

/** Analytics and Ratings & reviews as two rows, each opening its own sheet.
 * Web twin: ProductInsightRows. */
export function ProductInsights({ productId }: Readonly<{ productId: string }>) {
  const { t } = useTranslation();
  const { color, primary } = useThemeColors();
  const [openId, setOpenId] = useState<(typeof ROWS)[number]['id'] | null>(null);
  const open = ROWS.find((row) => row.id === openId);
  return (
    <>
      <SurfaceCard paddingVertical={spacing.xs}>
        {ROWS.map((row, index) => (
          <XStack
            key={row.id}
            testID={`product-insight-${row.id}`}
            role="button"
            tabIndex={0}
            onPress={() => setOpenId(row.id)}
            pressStyle={PRESS_STYLE.row}
            alignItems="center"
            gap={spacing.md}
            minHeight={56}
            borderTopWidth={index === 0 ? 0 : 1}
            borderColor="$borderColor"
          >
            <MaterialIcons name={row.icon} size={24} color={primary} />
            <YStack flex={1}>
              <Text fontSize={15} fontWeight="700" color="$color">
                {t(row.title)}
              </Text>
              {row.hint ? (
                <Text fontSize={12} color="$muted">
                  {t(row.hint)}
                </Text>
              ) : null}
            </YStack>
            <MaterialIcons name="chevron-right" size={24} color={color} />
          </XStack>
        ))}
      </SurfaceCard>
      {open ? (
        <DuncitDialog
          open
          onClose={() => setOpenId(null)}
          testID="product-insight-sheet"
          title={t(open.title)}
          closeLabel={t('shell.common.close')}
        >
          <open.Panel productId={productId} inSheet />
        </DuncitDialog>
      ) : null}
    </>
  );
}
